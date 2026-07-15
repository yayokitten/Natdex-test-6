// Moveset fetching - pulls real learnset data from PokeAPI on demand (needs internet the
// first time per Pokemon), then caches locally so it's available offline after that.
// This exists because hand-typing accurate multi-generation movesets for 151 Pokemon
// isn't reliable to do from memory - PokeAPI is the actual source of truth for this.

const VG_TO_GEN = {
  "red-blue":1,"yellow":1,
  "gold-silver":2,"crystal":2,
  "ruby-sapphire":3,"emerald":3,"firered-leafgreen":3,"colosseum":3,"xd":3,
  "diamond-pearl":4,"platinum":4,"heartgold-soulsilver":4,
  "black-white":5,"black-2-white-2":5,
  "x-y":6,"omega-ruby-alpha-sapphire":6,
  "sun-moon":7,"ultra-sun-ultra-moon":7,"lets-go-pikachu-lets-go-eevee":7,
  "sword-shield":8,"brilliant-diamond-shining-pearl":8,"legends-arceus":8,
  "scarlet-violet":9
};
const VG_LABEL = {
  "red-blue":"Red/Blue","yellow":"Yellow",
  "gold-silver":"Gold/Silver","crystal":"Crystal",
  "ruby-sapphire":"Ruby/Sapphire","emerald":"Emerald","firered-leafgreen":"FireRed/LeafGreen",
  "colosseum":"Colosseum","xd":"XD: Gale of Darkness",
  "diamond-pearl":"Diamond/Pearl","platinum":"Platinum","heartgold-soulsilver":"HeartGold/SoulSilver",
  "black-white":"Black/White","black-2-white-2":"Black 2/White 2",
  "x-y":"X/Y","omega-ruby-alpha-sapphire":"Omega Ruby/Alpha Sapphire",
  "sun-moon":"Sun/Moon","ultra-sun-ultra-moon":"Ultra Sun/Ultra Moon","lets-go-pikachu-lets-go-eevee":"Let's Go Pikachu/Eevee",
  "sword-shield":"Sword/Shield","brilliant-diamond-shining-pearl":"Brilliant Diamond/Shining Pearl","legends-arceus":"Legends: Arceus",
  "scarlet-violet":"Scarlet/Violet"
};
const GEN_ROMAN = {1:"I",2:"II",3:"III",4:"IV",5:"V",6:"VI",7:"VII",8:"VIII",9:"IX"};

function titleCaseMove(kebab){
  return kebab.split("-").map(w=>w[0].toUpperCase()+w.slice(1)).join(" ");
}

function movesetCacheKey(id){ return `moveset_v3_${id}`; } // v3: now keyed per version-group, not flattened per-generation
function getCachedMoveset(id){
  try{
    const cached = localStorage.getItem(movesetCacheKey(id));
    return cached ? JSON.parse(cached) : null;
  }catch(e){ return null; }
}
function setCachedMoveset(id, data){
  try{ localStorage.setItem(movesetCacheKey(id), JSON.stringify(data)); }catch(e){}
}

// Called automatically when a detail page renders - shows cached data instantly, no click needed.
function renderMovesetSection(id){
  const cached = getCachedMoveset(id);
  if(cached){
    renderMovesetData(cached);
    return;
  }
  const container = document.getElementById("movesetWrap");
  container.innerHTML = `<button class="back-btn" style="background:var(--accent-deep);color:#fff;padding:9px 16px;border-radius:999px;font-weight:600" onclick="loadMovesets(${id})">Load this Pokemon's movesets &darr;</button>
    <p style="color:var(--muted);font-size:0.78rem;margin-top:6px">Or use "Sync All" on the Dex tab to fetch and save every Pokemon's movesets in one go.</p>`;
}

async function loadMovesets(id){
  const container = document.getElementById("movesetWrap");
  container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Loading from PokeAPI...</p>`;
  try{
    const res = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`);
    const data = await res.json();
    const parsed = parsePokeApiMoves(data.moves);
    setCachedMoveset(id, parsed);
    renderMovesetData(parsed);
  }catch(err){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">
      Couldn't reach PokeAPI (no internet right now?). Try again when you're online, or use "Sync All" on the Dex tab once you have a connection.
    </p>`;
  }
}

function countCachedMovesets(){
  let n = 0;
  for(let id=1; id<=151; id++){ if(getCachedMoveset(id)) n++; }
  return n;
}

let syncing = false;
async function syncAllMovesets(idList, btnId, statusId){
  idList = idList || Array.from({length:151},(_,i)=>i+1);
  btnId = btnId===undefined ? "syncBtn" : btnId;
  statusId = statusId===undefined ? "syncStatus" : statusId;
  const btn = document.getElementById(btnId);
  const status = document.getElementById(statusId);
  if(btn && btn.disabled) return;
  if(btn) btn.disabled = true;

  const queue = [];
  idList.forEach(id=>{ if(!getCachedMoveset(id)) queue.push(id); });
  let done = idList.length - queue.length;
  let failed = 0;
  const total = idList.length;

  async function worker(workerNum){
    while(queue.length){
      const id = queue.shift();
      if(status) status.textContent = `Syncing movesets (10 at a time)... ${done}/${total} saved`;
      try{
        const res = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`);
        const data = await res.json();
        setCachedMoveset(id, parsePokeApiMoves(data.moves));
        done++;
      }catch(e){
        failed++;
      }
      await new Promise(r=>setTimeout(r, 100));
    }
  }
  // 10 concurrent workers - genuinely 10 requests in flight at once.
  await Promise.all(Array.from({length:10}, (_,i)=>worker(i)));

  if(status) status.textContent = failed>0
    ? `Done - ${done}/${total} saved offline. ${failed} failed (connection dropped?) - run sync again to retry those.`
    : `All ${total} movesets saved offline. You won't need internet for this again.`;
  if(btn) btn.disabled = false;
  syncing = false;
  if(typeof renderDexList === "function" && document.getElementById("dexGrid")){
    renderDexList(document.getElementById("dexSearch") ? document.getElementById("dexSearch").value : "");
  }
  return done;
}

function parsePokeApiMoves(moves){
  // Structure: { [versionGroupName]: { gen, levelUp: [{name,level}], machine: [name], tutor: [name], egg: [name] } }
  // Keyed per actual game (Sun/Moon vs Ultra Sun/Moon vs Let's Go are different learnsets
  // even within the same generation) instead of flattened per-generation.
  const byVG = {};
  moves.forEach(mEntry=>{
    const moveName = titleCaseMove(mEntry.move.name);
    mEntry.version_group_details.forEach(vgd=>{
      const vgName = vgd.version_group.name;
      const gen = VG_TO_GEN[vgName];
      if(!gen) return;
      if(!byVG[vgName]) byVG[vgName] = {gen, levelUp:[], machine:new Set(), tutor:new Set(), egg:new Set()};
      const method = vgd.move_learn_method.name;
      if(method==="level-up"){
        if(!byVG[vgName].levelUp.some(m=>m.name===moveName && m.level===vgd.level_learned_at)){
          byVG[vgName].levelUp.push({name:moveName, level:vgd.level_learned_at});
        }
      } else if(method==="machine"){
        byVG[vgName].machine.add(moveName);
      } else if(method==="tutor"){
        byVG[vgName].tutor.add(moveName);
      } else if(method==="egg"){
        byVG[vgName].egg.add(moveName);
      }
    });
  });
  const out = {};
  Object.keys(byVG).forEach(vg=>{
    const g = byVG[vg];
    out[vg] = {
      gen: g.gen,
      levelUp: g.levelUp.sort((a,b)=>a.level-b.level),
      machine: [...g.machine].sort(),
      tutor: [...g.tutor].sort(),
      egg: [...g.egg].sort()
    };
  });
  return out;
}

async function renderMovesetData(byVG){
  const container = document.getElementById("movesetWrap");
  const vgNames = Object.keys(byVG);
  if(vgNames.length===0){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">No moveset data returned.</p>`;
    return;
  }
  // Group version groups under their generation for the outer accordion
  const byGen = {};
  vgNames.forEach(vg=>{
    const gen = byVG[vg].gen;
    if(!byGen[gen]) byGen[gen] = [];
    byGen[gen].push(vg);
  });
  const gens = Object.keys(byGen).map(Number).sort((a,b)=>a-b);

  const allNames = new Set();
  vgNames.forEach(vg=>{
    byVG[vg].levelUp.forEach(m=>allNames.add(m.name.toLowerCase().replace(/\s+/g,"-")));
    byVG[vg].machine.forEach(n=>allNames.add(n.toLowerCase().replace(/\s+/g,"-")));
    byVG[vg].tutor.forEach(n=>allNames.add(n.toLowerCase().replace(/\s+/g,"-")));
    byVG[vg].egg.forEach(n=>allNames.add(n.toLowerCase().replace(/\s+/g,"-")));
  });
  const needFetch = [...allNames].filter(n=>!getCachedMoveDetail(n));

  container.innerHTML = gens.map(gen=>{
    const vgsInGen = byGen[gen];
    const tabsHtml = vgsInGen.length>1 ? `<div class="vg-tabs">${vgsInGen.map((vg,i)=>
      `<button class="vg-tab ${i===0?'active':''}" data-vg="${vg}" onclick="switchVgTab(${gen},'${vg}')">${VG_LABEL[vg]||vg}</button>`
    ).join("")}</div>` : `<div class="vg-tabs"><span class="vg-tab active" style="cursor:default">${VG_LABEL[vgsInGen[0]]||vgsInGen[0]}</span></div>`;
    return `<details class="gym-card">
      <summary><span class="badge" style="background:var(--accent-deep)">${GEN_ROMAN[gen]||gen}</span> Generation ${GEN_ROMAN[gen]||gen}</summary>
      ${tabsHtml}
      <div id="genbody_${gen}"><p style="color:var(--muted);font-size:0.78rem;padding:6px 0">Loading move details...</p></div>
    </details>`;
  }).join("");

  window._movesetByVG = byVG;
  window._movesetByGen = byGen;

  if(needFetch.length){
    await fetchMoveDetailsBatch(needFetch, 4);
  }
  gens.forEach(gen=>renderGenTable(gen, byVG[byGen[gen][0]]));
}

function switchVgTab(gen, vg){
  document.querySelectorAll(`#genbody_${gen}`)[0].closest("details").querySelectorAll(".vg-tab").forEach(t=>{
    t.classList.toggle("active", t.dataset.vg===vg);
  });
  renderGenTable(gen, window._movesetByVG[vg]);
}

function moveRowHtml(name, level){
  const key = name.toLowerCase().replace(/\s+/g,"-");
  const d = getCachedMoveDetail(key);
  if(!d){
    return `<tr><td>${level!=null?"Lv."+level:"-"}</td><td onclick="jumpToMove('${key}')" style="cursor:pointer;text-decoration:underline;color:var(--accent-deep)">${name}</td><td colspan="4" style="color:var(--muted)">details unavailable offline</td></tr>`;
  }
  return `<tr>
    <td>${level!=null?"Lv."+level:"-"}</td>
    <td onclick="jumpToMove('${key}')" style="cursor:pointer;text-decoration:underline;color:var(--accent-deep)">${d.name}</td>
    <td><span class="type-pill t-${d.type}">${t3(d.type)}</span></td>
    <td>${moveCategoryIcon(d.category)}</td>
    <td>${d.power??"-"}</td>
    <td>${d.accuracy??"-"}</td>
  </tr>`;
}

function renderGenTable(gen, g){
  const el = document.getElementById("genbody_"+gen);
  if(!el) return;
  const table = (title, rows)=> rows.length ? `
    <div class="section-label" style="margin:8px 0 4px">${title}</div>
    <div style="overflow-x:auto"><table class="move-table">
      <tr><th>Lv</th><th>Move</th><th>Type</th><th>Cat</th><th>Pwr</th><th>Acc</th></tr>
      ${rows}
    </table></div>` : "";

  const levelRows = g.levelUp.map(m=>moveRowHtml(m.name, m.level)).join("");
  const machineRows = g.machine.map(n=>moveRowHtml(n, null)).join("");
  const tutorRows = g.tutor.map(n=>moveRowHtml(n, null)).join("");
  const eggRows = g.egg.map(n=>moveRowHtml(n, null)).join("");

  el.innerHTML = table("Level-up", levelRows) + table("Machine (TM/HM)", machineRows) + table("Tutor", tutorRows) + table("Egg Moves", eggRows)
    || `<p style="color:var(--muted);font-size:0.78rem">No moves recorded for this generation.</p>`;
}
