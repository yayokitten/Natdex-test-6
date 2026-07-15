// App logic - original code. All descriptions/text authored for this app; game data (stats,
// types, moves, trainer teams) are facts, not copyrighted expression.

let selectedMon = null;

function typePill(t){ return `<span class="type-pill t-${t}">${t}</span>`; }
function t3(t){ return t.slice(0,3).toUpperCase(); }

function exactMatchups(types){
  const mult = {};
  TYPES.forEach(t=>mult[t]=1);
  types.forEach(pt=>{
    const chart = TYPE_CHART[pt];
    chart.weak.forEach(t=>mult[t]*=2);
    chart.resist.forEach(t=>mult[t]*=0.5);
    chart.immune.forEach(t=>mult[t]*=0);
  });
  return mult;
}
function multClass(m){
  if(m===0) return "mult-0";
  if(m===4) return "mult-4";
  if(m===2) return "mult-2";
  if(m===0.5) return "mult-half";
  if(m===0.25) return "mult-quarter";
  return "mult-1";
}
function multLabel(m){
  if(m===0) return "0";
  if(m===4) return "4×";
  if(m===2) return "2×";
  if(m===0.5) return "½×";
  if(m===0.25) return "¼×";
  return "1×";
}

let dexPageSize = 100;
function renderDexList(filter=""){
  const q = filter.trim().toLowerCase();
  const entries = getDexEntries();
  const filtered = entries.filter(p=>p.name.toLowerCase().includes(q) || String(p.id).includes(q));
  const rows = filtered.slice(0, dexPageSize);
  document.getElementById("dexGrid").innerHTML = rows.map(p=>{
    const staticMon = POKEMON.find(x=>x.id===p.id);
    const core = getCachedCore(p.id);
    const types = core ? core.types : (staticMon ? staticMon.types : null);
    return `
    <div class="dex-card" onclick="openDetail(${p.id})">
      <span class="id">#${String(p.id).padStart(3,"0")}</span>
      ${spriteImg(p.id,"dex-icon",40)}
      <span class="name">${p.name}</span>
      <span>${types ? types.map(typePill).join("") : `<span style="color:var(--muted);font-family:var(--mono);font-size:0.6rem">not loaded</span>`}</span>
    </div>
  `;}).join("");
  if(filtered.length > dexPageSize){
    document.getElementById("dexGrid").insertAdjacentHTML("beforeend", `<button class="back-btn" style="background:var(--accent-deep);color:#fff;padding:9px 16px;border-radius:999px;font-weight:600;width:100%;margin-top:6px" onclick="loadMoreDex()">Load More (${filtered.length - dexPageSize} remaining)</button>`);
  }
}
function loadMoreDex(){
  dexPageSize += 150;
  renderDexList(document.getElementById("dexSearch").value);
}

let artworkZoomed = false;
function toggleArtworkZoom(){
  const img = document.getElementById("artworkImg");
  artworkZoomed = !artworkZoomed;
  if(artworkZoomed){
    img.style.width = "340px";
    img.style.height = "340px";
    img.style.cursor = "zoom-out";
  } else {
    img.style.width = "220px";
    img.style.height = "220px";
    img.style.cursor = "zoom-in";
  }
}

function openDetail(id){
  const staticMon = POKEMON.find(p=>p.id===id);
  if(staticMon){
    selectedMon = staticMon;
  } else {
    const indexEntry = NATIONAL_INDEX && NATIONAL_INDEX.find(e=>e.id===id);
    selectedMon = {id, name: indexEntry ? indexEntry.name : `#${id}`, isPlaceholder:true};
  }
  artworkZoomed = false;
  switchView("detail");
  renderDetail();
}

function statClass(v){
  if(v<50) return "stat-lt50";
  if(v<80) return "stat-lt80";
  if(v<100) return "stat-lt100";
  if(v<120) return "stat-lt120";
  if(v<150) return "stat-lt150";
  return "stat-ge150";
}

function genderLine(g){
  if(g==="genderless") return "Genderless";
  return `${g[0]}% male, ${g[1]}% female`;
}

function findEvoNode(tree, id){
  if(tree.id===id) return tree;
  for(const c of tree.children){
    const r = findEvoNode(c, id);
    if(r) return r;
  }
  return null;
}
function findParent(tree, id, parent=null){
  if(tree.id===id) return parent;
  for(const c of tree.children){
    const r = findParent(c, id, tree);
    if(r!==undefined && r!==null) return r;
  }
  return null;
}
function renderEvoNode(node, currentId){
  const isCurrent = node.id===currentId;
  let html = `<div class="evo-node ${isCurrent?"current":""}" onclick="openDetail(${node.id})">
    <div class="ename">${node.name}</div>
    <div class="enum">#${String(node.id).padStart(3,"0")}</div>
  </div>`;
  if(node.children.length){
    html += `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">`;
    node.children.forEach(c=>{
      const isTrade = c.method==="Trade";
      html += `<div class="evo-method"><span class="evo-arrow">&darr;</span> ${isTrade? tradeIconSVG()+' Trade':c.method} ${isTrade?'':''}</div>`;
      html += renderEvoNode(c, currentId);
    });
    html += `</div>`;
  }
  return html;
}
function renderEvoTree(mon){
  const tree = EVO_TREES[mon.family];
  if(tree.children.length===0 && findParent(tree,mon.id)===null && tree.id===mon.id && tree.children.length===0){
    return `<p style="color:var(--muted)">This Pokemon does not evolve in Red/Blue/Yellow.</p>`;
  }
  // If tree has branches at root (e.g. Eevee), render specially
  if(tree.children.length>1){
    let html = `<div class="evo-tree"><div class="evo-node ${tree.id===mon.id?"current":""}" onclick="openDetail(${tree.id})"><div class="ename">${tree.name}</div><div class="enum">#${String(tree.id).padStart(3,"0")}</div></div>`;
    html += `<div class="evo-branch-wrap">`;
    tree.children.forEach(c=>{
      html += `<div style="display:flex;flex-direction:column;align-items:center">
        <div class="evo-method"><span class="evo-arrow">&darr;</span> ${c.method}</div>
        <div class="evo-node ${c.id===mon.id?"current":""}" onclick="openDetail(${c.id})"><div class="ename">${c.name}</div><div class="enum">#${String(c.id).padStart(3,"0")}</div></div>
      </div>`;
    });
    html += `</div></div>`;
    return html;
  }
  return `<div class="evo-tree">${renderEvoNode(tree, mon.id)}</div>`;
}

function renderDetail(){
  const p = selectedMon;
  const bundle = getCachedCoreBundle(p.id);
  const isLive = !!bundle;

  if(!isLive && p.isPlaceholder){
    document.getElementById("detailPanel").innerHTML = `
      <button class="back-btn" onclick="switchView('dex')">&larr; Back to Dex</button>
      <div style="text-align:center;padding:30px 10px">
        <img src="${iconUrl(p.id)}" style="height:64px;width:64px;object-fit:contain" loading="lazy" onerror="this.style.display='none'" alt="">
        <h2>#${String(p.id).padStart(3,"0")} ${p.name}</h2>
        <p style="color:var(--muted);font-size:0.85rem">Not synced yet - this Pokemon is outside the offline Kanto set. Load it from PokeAPI (needs internet once, then cached forever).</p>
        <button class="back-btn" style="background:#2e9e5b;color:#fff;padding:10px 20px;border-radius:999px;font-weight:600" onclick="loadCoreForDetail(${p.id})">Load ${p.name} from PokeAPI</button>
      </div>
    `;
    return;
  }

  // Normalize to one shape regardless of source, so the rendering below doesn't care.
  const statNames = ["HP","ATK","DEF","SPA","SPD","SPE"];
  const statKeys = ["hp","attack","defense","special-attack","special-defense","speed"];
  const stats = isLive ? statKeys.map(k=>bundle.core.stats[k]) : p.stats;
  const types = isLive ? bundle.core.types : p.types;
  const ability1 = isLive ? bundle.core.ability1 : p.ability1;
  const ability2 = isLive ? bundle.core.ability2 : p.ability2;
  const hidden = isLive ? bundle.core.hidden : p.hidden;
  const height = isLive ? bundle.core.height : p.height;
  const weight = isLive ? bundle.core.weight : p.weight;
  const genus = isLive ? bundle.species.genus : p.species;
  const eggGroups = isLive ? bundle.species.eggGroups : p.eggGroups;
  const eggCycles = isLive ? bundle.species.hatchCounter : p.eggCycles;

  const statsHtml = stats.map((v,i)=>`
    <div class="stat-row">
      <span class="label">${statNames[i]}</span>
      <span class="stat-bar"><i class="${statClass(v)}" style="width:${Math.min(100,v/1.8)}%"></i></span>
      <span class="val">${v}</span>
    </div>
  `).join("");
  const total = stats.reduce((a,b)=>a+b,0);

  const matchups = exactMatchups(types);
  const defenseRow = TYPES.map(t=>{
    const m = matchups[t];
    return `<div class="defense-chip">
      <div class="tname t-${t}">${t3(t)}</div>
      <div class="mult ${multClass(m)}">${multLabel(m)}</div>
    </div>`;
  }).join("");

  const abilitiesHtml = `
    <div class="ability-list">
      <div><span class="slot" style="display:inline-block;margin-bottom:4px">1</span> <strong>${titleCaseMove(ability1||"")}</strong></div>
      ${ability2 ? `<div><span class="slot" style="display:inline-block;margin:4px 0">2</span> <strong>${titleCaseMove(ability2)}</strong></div>` : ""}
      ${hidden ? `<div><span class="slot" style="display:inline-block;margin:4px 0">H</span> <strong>${titleCaseMove(hidden)}</strong> <span style="color:var(--muted);font-size:0.78rem">(hidden)</span></div>` : ""}
    </div>
  `;

  let gRatio;
  if(isLive){
    gRatio = bundle.species.genderRate===-1 ? "Genderless" : `${100-(bundle.species.genderRate/8*100)}% male, ${bundle.species.genderRate/8*100}% female`;
  } else {
    gRatio = p.gender==="genderless" ? "Genderless" : genderLine(p.gender);
  }

  const sourceTag = isLive
    ? `<span style="color:#2e9e5b;font-family:var(--mono);font-size:0.65rem">&#10003; LIVE POKEAPI DATA</span>`
    : `<span style="color:var(--muted);font-family:var(--mono);font-size:0.65rem;cursor:pointer;text-decoration:underline" onclick="loadCoreForDetail(${p.id})">LOCAL DATA - TAP TO VERIFY WITH POKEAPI</span>`;

  document.getElementById("detailPanel").innerHTML = `
    <button class="back-btn" onclick="switchView('dex')">&larr; Back to Dex</button>
    <div style="text-align:center">
      <img id="artworkImg" src="${artworkUrl(p.id)}" width="220" height="220" loading="lazy" onerror="this.onerror=null;this.src='${spriteUrl(p.id)}'" onclick="toggleArtworkZoom()" alt="" style="background:var(--panel-2);border-radius:16px;padding:8px;max-width:100%;cursor:zoom-in;transition:all 0.25s ease">
    </div>
    <p style="text-align:center;color:var(--muted);font-size:0.72rem;margin-top:-6px">Tap artwork to zoom</p>
    <div style="text-align:center;margin:4px 0">${sourceTag}</div>
    <h2 style="margin-bottom:0">#${String(p.id).padStart(3,"0")} ${p.name}</h2>
    <div class="species-line">${genus}</div>
    <div>${types.map(typePill).join("")}</div>

    <div class="section-label">Base Stats <span style="color:var(--muted);font-weight:400">(total ${total})</span></div>
    ${statsHtml}

    <div class="section-label">Abilities</div>
    ${abilitiesHtml}

    <div class="section-label">Trivia</div>
    <div class="trivia-grid">
      <div class="trivia-item"><div class="tl">Height</div><div class="tv">${height} m</div></div>
      <div class="trivia-item"><div class="tl">Weight</div><div class="tv">${weight} kg</div></div>
      <div class="trivia-item"><div class="tl">Gender Ratio</div><div class="tv">${gRatio}</div></div>
      <div class="trivia-item"><div class="tl">Egg Cycles</div><div class="tv">${eggCycles}</div></div>
      <div class="trivia-item"><div class="tl">Egg Groups</div><div class="tv">${eggGroups.join(", ")}</div></div>
      <div class="trivia-item"><div class="tl">National No.</div><div class="tv">#${String(p.id).padStart(3,"0")}</div></div>
    </div>

    <div class="section-label">Evolution Line</div>
    <div id="evoTreeWrap">${isLive && bundle.evoTree ? renderLiveEvoTree(bundle.evoTree, p.id) : renderEvoTree(p)}</div>

    <div class="section-label">Type Matchups (3-letter codes)</div>
    <div class="defense-row">${defenseRow}</div>

    <div class="section-label">Movesets (all generations)</div>
    <div id="movesetWrap"></div>

    <div class="section-label">Wild Encounter Locations</div>
    <div id="locationsWrap">
      <button class="back-btn" style="background:var(--accent-deep);color:#fff;padding:9px 16px;border-radius:999px;font-weight:600" onclick="loadLocations(${p.id})">Load locations from PokeAPI &darr;</button>
    </div>
  `;
  renderMovesetSection(p.id);
  const cachedLoc = getCachedLocations(p.id);
  if(cachedLoc) renderLocations(cachedLoc);
}

async function loadCoreForDetail(id){
  try{ await loadCoreData(id); renderDetail(); }
  catch(e){ /* stays on local data if offline */ }
}

function renderLiveEvoTree(node, currentId, depth){
  depth = depth||0;
  const isCurrent = String(node.speciesId)===String(currentId);
  let html = `<div class="evo-tree" style="${depth?'margin-top:2px':''}">
    <div class="evo-node ${isCurrent?"current":""}" onclick="openDetailById(${node.speciesId})">
      <div class="ename">${node.name}</div>
    </div>`;
  if(node.children.length>1){
    html += `<div class="evo-branch-wrap">`;
    node.children.forEach(c=>{
      html += `<div style="display:flex;flex-direction:column;align-items:center">
        <div class="evo-method"><span class="evo-arrow">&darr;</span> ${c.method||"Evolves"}</div>
        ${renderLiveEvoTree(c, currentId, depth+1)}
      </div>`;
    });
    html += `</div>`;
  } else if(node.children.length===1){
    const c = node.children[0];
    html += `<div class="evo-method"><span class="evo-arrow">&darr;</span> ${c.method||"Evolves"}</div>${renderLiveEvoTree(c, currentId, depth+1)}`;
  }
  html += `</div>`;
  return html;
}
function openDetailById(id){ openDetail(Number(id)); }

async function loadNationalIndexUI(){
  const status = document.getElementById("nationalIndexStatus");
  const btn = document.getElementById("syncNationalBtn");
  btn.disabled = true;
  status.textContent = "Loading National Dex index...";
  try{
    const list = await fetchNationalIndex();
    status.textContent = `Loaded ${list.length} Pokemon (names + numbers). Tap any in the Dex tab to load its full data.`;
    renderDexList(document.getElementById("dexSearch").value);
  }catch(e){
    status.textContent = "Couldn't reach PokeAPI - try again when online. Kanto's 151 still work fully offline in the meantime.";
  }
  btn.disabled = false;
}

function renderTypeChart(){
  let html = `<div class="chart-scroll"><table class="chart-table"><tr><th></th>`;
  TYPES.forEach(t=>html+=`<th class="t-${t}">${t3(t)}</th>`);
  html += `</tr>`;
  TYPES.forEach(atk=>{
    html += `<tr><th class="rowhead t-${atk}">${t3(atk)}</th>`;
    TYPES.forEach(def=>{
      let m = 1;
      const chart = TYPE_CHART[def];
      if(chart.weak.includes(atk)) m=2;
      if(chart.resist.includes(atk)) m=0.5;
      if(chart.immune.includes(atk)) m=0;
      const cls = m===2?"eff-2":m===0.5?"eff-05":m===0?"eff-0":"eff-1";
      const label = m===2?"2":m===0.5?"½":m===0?"0":"";
      html += `<td class="${cls}">${label}</td>`;
    });
    html += `</tr>`;
  });
  html += `</table></div>`;
  document.getElementById("typeChartWrap").innerHTML = html;
}

function categorizedMatchups(types){
  const m = exactMatchups(types);
  const buckets = {4:[], 2:[], 0.5:[], 0.25:[], 0:[]};
  TYPES.forEach(t=>{ if(buckets[m[t]]) buckets[m[t]].push(t); });
  return buckets;
}

function renderDualTypeChart(){
  const groups = {};
  getAllKnownPokemon().forEach(p=>{
    const key = p.types.join("|");
    if(!groups[key]) groups[key] = {types: p.types, mons: []};
    groups[key].mons.push(p);
  });
  const sorted = Object.values(groups).sort((a,b)=>b.mons.length-a.mons.length);

  let table = `<div class="chart-scroll"><table class="chart-table"><tr><th>Type</th><th>#</th>`;
  TYPES.forEach(t=>table+=`<th class="t-${t}">${t3(t)}</th>`);
  table += `</tr>`;
  sorted.forEach((g,i)=>{
    const matchups = exactMatchups(g.types);
    table += `<tr style="cursor:pointer" onclick="toggleTypeGroup(${i})"><td style="text-align:left;white-space:nowrap">${g.types.map(typePill).join("")}</td><td style="font-family:var(--mono);font-weight:700">${g.mons.length}</td>`;
    TYPES.forEach(t=>{
      const m = matchups[t];
      const cls = m===4?"eff-2":m===2?"eff-2":m===0.5?"eff-05":m===0.25?"eff-05":m===0?"eff-0":"eff-1";
      const label = m===4?"4":m===2?"2":m===0.5?"½":m===0.25?"¼":m===0?"0":"";
      table += `<td class="${cls}">${label}</td>`;
    });
    table += `</tr>`;
    table += `<tr id="typegroup-${i}" style="display:none"><td colspan="${TYPES.length+2}" style="text-align:left;padding:8px;background:var(--panel-2)">
      ${g.mons.map(p=>`<span class="type-pill" style="background:var(--accent-deep);cursor:pointer;margin:2px" onclick="event.stopPropagation();openDetail(${p.id})">${spriteImg(p.id,"",16)} ${p.name}</span>`).join("")}
    </td></tr>`;
  });
  table += `</table></div>`;
  document.getElementById("dualTypeWrap").innerHTML = table;
}
function toggleTypeGroup(i){
  const row = document.getElementById("typegroup-"+i);
  row.style.display = row.style.display==="none" ? "table-row" : "none";
}

function renderAbilitySearch(filter=""){
  const q = filter.trim().toLowerCase();
  if(q.length < 2){
    document.getElementById("moveResults").innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Type an ability name to search (e.g. "Levitate", "Intimidate").</p>`;
    return;
  }
  const matchedNames = Object.keys(ABILITY_INFO).filter(a=>a.toLowerCase().includes(q));
  if(matchedNames.length===0){
    document.getElementById("moveResults").innerHTML = `<p style="color:var(--muted);font-size:0.85rem">No ability matches "${filter}".</p>`;
    return;
  }
  let html = "";
  matchedNames.slice(0,6).forEach(abName=>{
    const info = ABILITY_INFO[abName];
    const holders = getAllKnownPokemon().filter(p=>p.ability1===abName || p.ability2===abName || p.hidden===abName);
    html += `<div class="ability-card">
      <h4>${abName}</h4>
      <div class="gen-tag">Introduced: Generation ${info.gen}</div>
      <p>${info.desc}</p>
      <div class="section-label" style="margin:8px 0 4px">Found on (${holders.length})</div>
      ${holders.map(p=>{
        const slot = p.ability1===abName ? "1" : p.ability2===abName ? "2" : "H";
        return `<div class="dex-card" style="margin-bottom:4px" onclick="openDetail(${p.id})">
          <span class="slot">${slot}</span>
          ${spriteImg(p.id,"",35)}
          <span class="id">#${String(p.id).padStart(3,"0")}</span>
          <span class="name">${p.name}</span>
        </div>`;
      }).join("")}
    </div>`;
  });
  document.getElementById("moveResults").innerHTML = html;
}

async function jumpToMove(key){
  switchView("moveSearch");
  const input = document.getElementById("moveNameSearch");
  input.value = titleCaseMove(key);
  if(!getCachedMoveDetail(key)){
    try{ await fetchMoveDetail(key); }catch(e){}
  }
  renderMoveNameSearch(key);
}
async function initMoveSearch(){
  try{
    moveIndexCache = await getMoveIndex();
    document.getElementById("moveIndexStatus").textContent = `${moveIndexCache.length} moves indexed (Gen 1-9, mainline games). Tap a result to load full details.`;
  }catch(e){
    document.getElementById("moveIndexStatus").textContent = "Couldn't load the move index - needs internet the first time. Try again when online.";
  }
}
function renderMoveNameSearch(filter){
  const results = document.getElementById("moveSearchResults");
  if(!moveIndexCache){ results.innerHTML = ""; return; }
  const q = (filter!==undefined ? filter : document.getElementById("moveNameSearch").value).trim().toLowerCase().replace(/\s+/g,"-");
  const catFilter = document.getElementById("moveCatFilter").value;
  const powerSort = document.getElementById("movePowerSort").value;
  const accSort = document.getElementById("moveAccSort").value;
  const filtersActive = catFilter || powerSort || accSort;

  if(!q && !filtersActive){ results.innerHTML = ""; return; }

  // With no text query but filters/sorts active: browse every cached move (data-driven,
  // since power/category/accuracy are only known for moves that have been fetched).
  let candidates = q ? moveIndexCache.filter(n=>n.includes(q)) : moveIndexCache;
  let withData = candidates.map(n=>({name:n, d:getCachedMoveDetail(n)}));

  if(filtersActive){
    withData = withData.filter(x=>x.d); // filtering/sorting needs cached data
    if(catFilter) withData = withData.filter(x=>x.d.category===catFilter);
    if(powerSort) withData = withData.filter(x=>x.d.power!=null);
    if(accSort) withData = withData.filter(x=>x.d.accuracy!=null);
    if(powerSort==="desc") withData.sort((a,b)=>b.d.power-a.d.power);
    if(powerSort==="asc") withData.sort((a,b)=>a.d.power-b.d.power);
    if(accSort==="desc") withData.sort((a,b)=>b.d.accuracy-a.d.accuracy);
    if(accSort==="asc") withData.sort((a,b)=>a.d.accuracy-b.d.accuracy);
  }

  const shown = withData.slice(0,40);
  if(shown.length===0){
    results.innerHTML = filtersActive
      ? `<p style="color:var(--muted);font-size:0.85rem">No cached moves match that filter yet. Run "Sync Full Move Database" to filter/sort across every move instead of just what's already loaded.</p>`
      : "";
    return;
  }

  results.innerHTML = shown.map(({name:n, d:cached})=>{
    if(cached){
      return `<div class="ability-card">
        <h4>${cached.name} <span class="type-pill t-${cached.type}">${cached.type}</span></h4>
        <div class="gen-tag">Gen ${cached.gen||"?"} · ${cached.category} · Power ${cached.power??"-"} · Acc ${cached.accuracy??"-"} · PP ${cached.pp??"-"}</div>
        <p>${cached.effect}</p>
        ${cached.extraFacts && cached.extraFacts.length ? `<ul style="margin:4px 0 0;padding-left:18px;font-size:0.82rem">${cached.extraFacts.map(f=>`<li>${f}</li>`).join("")}</ul>` : ""}
        ${cached.genNotes && cached.genNotes.length ? `<div class="section-label" style="margin:8px 0 2px;font-size:0.62rem">Worked differently in earlier games</div>
          ${cached.genNotes.map(n2=>`<div style="font-size:0.78rem;color:var(--muted);margin:2px 0"><strong style="color:var(--accent-deep)">${VG_LABEL[n2.vgName]||n2.vgName}:</strong> ${n2.text}</div>`).join("")}` : ""}
      </div>`;
    }
    return `<div class="ability-card" id="mv_${n}" style="cursor:pointer" onclick="loadOneMove('${n}')">
      <h4>${titleCaseMove(n)}</h4>
      <div class="gen-tag">Tap to load details</div>
    </div>`;
  }).join("");
}
async function loadOneMove(name){
  const el = document.getElementById("mv_"+name);
  if(el) el.querySelector(".gen-tag").textContent = "Loading...";
  try{
    await fetchMoveDetail(name);
    renderMoveNameSearch(document.getElementById("moveNameSearch").value);
  }catch(e){
    if(el) el.querySelector(".gen-tag").textContent = "Couldn't load (offline?)";
  }
}
function renderGimmickSearch(filter){
  const q = (filter!==undefined ? filter : document.getElementById("gimmickSearch").value).trim().toLowerCase();
  const typeFilter = document.getElementById("gimmickFilter").value;
  const container = document.getElementById("gimmickResults");
  // Browse-all mode: no text needed, just scan everything cached. Search narrows it down.
  const pool = q.length>=2 ? getDexEntries().filter(p=>p.name.toLowerCase().includes(q)) : getDexEntries();
  const withVarieties = pool.map(p=>({p, species: getCachedSpecies(p.id)}))
    .filter(x=>x.species && x.species.varieties && x.species.varieties.length>0)
    .map(x=>({p:x.p, species:x.species, varieties: typeFilter ? x.species.varieties.filter(v=>gimmickTag(v.name)===typeFilter) : x.species.varieties}))
    .filter(x=>x.varieties.length>0)
    .slice(0, 40);

  if(withVarieties.length===0){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Nothing cached yet has alternate forms of that type. Load some Pokemon (Dex tab, or a generation sync) - Megas/Gmax/regional forms will show up here automatically once their species data is cached.</p>`;
    return;
  }
  container.innerHTML = withVarieties.map(({p, varieties})=>`
    <div class="dual-cell">
      <strong>${p.name}</strong>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">
        ${varieties.map(v=>{
          const tag = gimmickTag(v.name);
          const cached = getCachedCore(v.id);
          return `<span class="type-pill" style="background:${isMegaName(v.name)?'#9d1959':isGmaxName(v.name)?'#c0392b':'var(--accent-deep)'};cursor:pointer;display:inline-flex;align-items:center;gap:4px" onclick="loadGimmickVariant(${v.id},'${v.name}',${p.id})">${spriteImg(v.id,"",20)} ${tag}: ${titleCaseMove(v.name)} ${cached?'&#10003;':''}</span>`;
        }).join("")}
      </div>
      <div id="gimmickDetail_${p.id}"></div>
    </div>
  `).join("");
}

async function loadGimmickVariant(id, name, baseId){
  const slot = document.getElementById("gimmickDetail_"+baseId);
  if(slot) slot.innerHTML = `<p style="color:var(--muted);font-size:0.8rem;padding:6px 0">Loading...</p>`;
  try{
    const core = await fetchCoreData(id);
    const statNames = ["HP","ATK","DEF","SPA","SPD","SPE"];
    const statKeys = ["hp","attack","defense","special-attack","special-defense","speed"];
    const stats = statKeys.map(k=>core.stats[k]);
    const html = `
      <div class="detail-panel" style="margin-top:8px">
        <div style="text-align:center"><img src="${artworkUrl(id)}" style="height:120px;width:120px;object-fit:contain" loading="lazy" onerror="this.onerror=null;this.src='${spriteUrl(id)}'" alt=""></div>
        <h3 style="margin:0;text-align:center">${titleCaseMove(name)}</h3>
        <div style="text-align:center">${core.types.map(typePill).join("")}</div>
        <div class="section-label">Stats (total ${stats.reduce((a,b)=>a+b,0)})</div>
        ${stats.map((v,i)=>`<div class="stat-row"><span class="label">${statNames[i]}</span><span class="stat-bar"><i class="${statClass(v)}" style="width:${Math.min(100,v/1.8)}%"></i></span><span class="val">${v}</span></div>`).join("")}
        <div class="section-label">Ability</div>
        <div><strong>${titleCaseMove(core.ability1||"")}</strong>${core.ability2?`, <strong>${titleCaseMove(core.ability2)}</strong>`:""}${core.hidden?` (hidden: <strong>${titleCaseMove(core.hidden)}</strong>)`:""}</div>
      </div>`;
    if(slot) slot.innerHTML = html;
  }catch(e){
    if(slot) slot.innerHTML = `<p style="color:var(--muted);font-size:0.8rem;padding:6px 0">Couldn't load (offline?).</p>`;
  }
}
function typeColorFor(t){
  const map = {rock:"#B8A038",water:"#6890F0",electric:"#F8D030",grass:"#78C850",poison:"#A040A0",
    psychic:"#F85888",fire:"#F08030",ground:"#E0C068"};
  return map[t] || "#8ecae6";
}

async function renderGenerationsList(){
  const container = document.getElementById("generationsWrap");
  try{
    const gens = await fetchGenerationsList();
    const globalHtml = `
      <div style="background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-bottom:12px">
        <button id="syncAllGensBtn" class="back-btn" style="background:#9d1959;color:#fff;padding:9px 16px;border-radius:999px;font-weight:600;width:100%" onclick="syncAllGenerations()">Sync EVERY Generation (full National Dex, data + movesets)</button>
        <p id="syncAllGensStatus" style="color:var(--muted);font-size:0.78rem;margin:6px 0 0">This is genuinely thousands of requests across ${gens.length} generations - will take a long time. Syncs one generation fully before starting the next.</p>
      </div>`;
    container.innerHTML = globalHtml + gens.map(g=>`
      <details class="gym-card">
        <summary><span class="badge" style="background:#9d1959">${GEN_ROMAN[g.id]||g.id}</span> Generation ${GEN_ROMAN[g.id]||g.id}</summary>
        <div id="genExpand_${g.id}">
          <button class="back-btn" style="background:var(--accent-deep);color:#fff;padding:8px 14px;border-radius:999px;font-weight:600;margin-top:8px" onclick="expandGeneration(${g.id})">Show Pokemon</button>
        </div>
      </details>
    `).join("");
  }catch(e){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Couldn't load generation list - try again when online.</p>`;
  }
}

async function syncAllGenerations(){
  const btn = document.getElementById("syncAllGensBtn");
  const status = document.getElementById("syncAllGensStatus");
  if(btn.disabled) return;
  btn.disabled = true;
  try{
    const gens = await fetchGenerationsList();
    for(const g of gens){
      status.textContent = `Syncing Generation ${GEN_ROMAN[g.id]||g.id} (${g.id}/${gens.length} generations)...`;
      const {species} = await fetchGenerationSpecies(g.id);
      const ids = species.map(s=>s.id);
      // null btnId - do NOT reuse syncAllGensBtn here, it's already disabled by this
      // outer function, which made the inner calls silently no-op on every single item.
      await syncAllCoreData(ids, null, "syncAllGensStatus");
      await syncAllMovesets(ids, null, "syncAllGensStatus");
    }
    status.textContent = `All ${gens.length} generations fully synced (data + movesets), saved offline.`;
    renderDexList(document.getElementById("dexSearch").value);
  }catch(e){
    status.textContent = "Sync interrupted - try again when online to continue where it left off (already-synced Pokemon are skipped).";
  }
  btn.disabled = false;
}

async function expandGeneration(genId){
  const slot = document.getElementById("genExpand_"+genId);
  slot.innerHTML = `<p style="color:var(--muted);font-size:0.8rem;padding:6px 0">Loading...</p>`;
  try{
    const {region, species} = await fetchGenerationSpecies(genId);
    slot.innerHTML = `
      <p style="color:var(--muted);font-size:0.78rem">Region: ${region?titleCaseMove(region):"?"} &middot; ${species.length} Pokemon</p>
      <button id="genSyncBtn_${genId}" class="back-btn" style="background:#2e9e5b;color:#fff;padding:8px 14px;border-radius:999px;font-weight:600" onclick="syncGeneration(${genId})">Sync This Generation (data + movesets)</button>
      <p id="genSyncStatus_${genId}" style="color:var(--muted);font-size:0.76rem;margin:4px 0 8px">Not synced yet.</p>
      <div style="display:flex;flex-wrap:wrap;gap:4px">
        ${species.map(s=>`<span class="type-pill" style="background:var(--accent-deep);cursor:pointer" onclick="openDetail(${s.id})">${spriteImg(s.id,"",18)} ${s.name}</span>`).join("")}
      </div>
    `;
  }catch(e){
    slot.innerHTML = `<p style="color:var(--muted);font-size:0.8rem">Couldn't load - try again when online.</p>`;
  }
}

function renderGames(){
  document.getElementById("gamesWrap").innerHTML = GAMES.map(g=>`
    <div class="game-card">
      <h3>${g.names.join(" / ")} (${g.year})</h3>
      <p>${g.blurb}</p>
      <div class="section-label">Version Exclusives</div>
      <div class="excl-col">
        ${Object.entries(g.exclusives).map(([ver,list])=>`
          <div><h4>${ver}</h4><ul style="list-style:none;padding:0">${list.map(n=>{
            const mon = POKEMON.find(x=>x.name===n);
            return `<li style="display:flex;align-items:center;gap:5px;padding:2px 0;cursor:pointer" onclick="${mon?`openDetail(${mon.id})`:''}">${mon?spriteImg(mon.id,"",30):""}${n}</li>`;
          }).join("")}</ul></div>
        `).join("")}
      </div>

      <div class="section-label">Gym Leaders</div>
      ${GYM_LEADERS.map(gl=>`
        <details class="gym-card">
          <summary>
            <span class="badge" style="background:${typeColorFor(gl.type)}">${gl.order}</span>
            ${gl.name} &middot; <span style="color:var(--muted);font-weight:400;font-size:0.8rem">${gl.city}</span>
          </summary>
          ${gl.team.map(m=>{
            const mon = POKEMON.find(x=>x.name===m.name);
            return `
            <div class="gym-mon" style="display:flex;gap:8px;align-items:flex-start">
              ${mon ? spriteImg(mon.id,"",45) : ""}
              <div>
                <span class="gm-name">${m.name}</span>
                <span class="gm-lvl">Lv. ${m.level}</span>
                ${m.types.map(typePill).join("")}
                <div class="gm-moves">${m.moves.join(" · ")}</div>
              </div>
            </div>
          `;}).join("")}
        </details>
      `).join("")}
    </div>
  `).join("");
}

function switchView(name){
  document.querySelectorAll(".view").forEach(v=>v.classList.remove("active"));
  document.getElementById("view-"+name).classList.add("active");
  syncNavDropdowns(name);
}

const NAV_GROUPS = {
  navEncyclopedia: ["dex","generations","detail","gimmick"],
  navMisc: ["types","dualtypes","games"],
  navData: ["moves","moveSearch"]
};
function syncNavDropdowns(activeView){
  Object.entries(NAV_GROUPS).forEach(([id,views])=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.value = views.includes(activeView) ? activeView : "";
  });
}
function navPick(el){
  switchView(el.value);
}

window.addEventListener("DOMContentLoaded", ()=>{
  renderDexList();
  renderTypeChart();
  renderDualTypeChart();
  renderGames();
  renderAbilitySearch();
  renderGenerationsList();

  // Lightweight, silent attempt - National Index is small (names+numbers only).
  // Fails quietly if offline; Kanto's 151 remain fully usable regardless.
  fetchNationalIndex().then(list=>{
    document.getElementById("nationalIndexStatus").textContent = `${list.length} Pokemon indexed. Tap any in the Dex tab to load its full data.`;
    renderDexList(document.getElementById("dexSearch").value);
  }).catch(()=>{});

  document.getElementById("dexSearch").addEventListener("input", e=>renderDexList(e.target.value));
  document.getElementById("moveSearch").addEventListener("input", e=>renderAbilitySearch(e.target.value));
  document.getElementById("moveNameSearch").addEventListener("input", e=>renderMoveNameSearch(e.target.value));
  document.getElementById("gimmickSearch").addEventListener("input", e=>renderGimmickSearch(e.target.value));
  syncNavDropdowns("dex");
  initMoveSearch();

  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("./sw.js").catch(()=>{});
  }
});
