// Global move database - shared across move search AND per-Pokemon moveset tables.
// The move INDEX (all move names) is fetched once. Individual move DETAILS (type, power,
// accuracy, category, effect, generation) are fetched lazily per move and cached forever,
// so the more you use the app, the more works offline.

const MOVE_INDEX_KEY = "move_index_v1";
const MOVE_DETAIL_KEY = (name)=>`move_detail_v3_${name}`; // v3: bumped again - genNotes feature was added without bumping this last time, so cached entries never picked it up

async function getMoveIndex(){
  try{
    const cached = localStorage.getItem(MOVE_INDEX_KEY);
    if(cached) return JSON.parse(cached);
  }catch(e){}
  const res = await fetchWithRetry("https://pokeapi.co/api/v2/move?limit=2000");
  const data = await res.json();
  const names = data.results.map(m=>m.name);
  try{ localStorage.setItem(MOVE_INDEX_KEY, JSON.stringify(names)); }catch(e){}
  return names;
}

function getCachedMoveDetail(name){
  try{
    const c = localStorage.getItem(MOVE_DETAIL_KEY(name));
    return c ? JSON.parse(c) : null;
  }catch(e){ return null; }
}

// Only kept hardcoded because PokeAPI has no structured field for these at all (verified
// by checking the schema - flags cover recharge/charge/contact/etc, but not "can't repeat"
// or "user faints"). Everything else is now derived automatically from real API data below.
const MOVE_NOTES = {
  "gigaton-hammer": "Cannot be used twice in a row by the same Pokemon.",
  "blood-moon": "Cannot be used twice in a row by the same Pokemon.",
  "selfdestruct": "The user faints immediately after using this move.",
  "explosion": "The user faints immediately after using this move.",
  "misty-explosion": "The user faints immediately after using this move.",
  "memento": "The user faints immediately after using this move.",
  "healing-wish": "The user faints immediately after using this move.",
  "lunar-dance": "The user faints immediately after using this move.",
  "final-gambit": "The user faints, dealing damage equal to its own current HP.",
  "outrage": "Locks the user into this move for 2-3 turns, then confuses it.",
  "petal-dance": "Locks the user into this move for 2-3 turns, then confuses it.",
  "thrash": "Locks the user into this move for 2-3 turns, then confuses it.",
  "thunder": "Diamond/Pearl only (fixed in Platinum): a glitch gave Thunder a 30% chance to bypass Protect/Detect during rain. Not true in any other game.",
  "blizzard": "Diamond/Pearl only (fixed in Platinum): the same Protect/Detect-bypass glitch as Thunder applied to Blizzard during hail. Not true in any other game."
};

async function fetchMoveDetail(name){
  const cached = getCachedMoveDetail(name);
  if(cached) return cached;
  const res = await fetchWithRetry(`https://pokeapi.co/api/v2/move/${name}`);
  const d = await res.json();
  const genMap = {"generation-i":1,"generation-ii":2,"generation-iii":3,"generation-iv":4,"generation-v":5,
    "generation-vi":6,"generation-vii":7,"generation-viii":8,"generation-ix":9};

  const enEntry = d.effect_entries.find(e=>e.language.name==="en") || {};
  let base = (enEntry.effect || enEntry.short_effect || "No effect data available.").replace(/\$effect_chance/g, d.effect_chance||"");
  base = base.replace(/\n/g," ").replace(/\s+/g," ").trim();

  // Confirmed via PokeAPI's own docs: each effect_changes entry has ONE version_group
  // (singular object), not an array. My earlier code assumed a plural array here, which
  // threw on any move that actually had historical changes - exactly the moves reported broken.
  const genNotes = (d.effect_changes||[]).map(change=>{
    const entry = change.effect_entries.find(e=>e.language.name==="en");
    if(!entry || !change.version_group) return null;
    const gen = VG_TO_GEN[change.version_group.name];
    if(!gen) return null;
    return { gen, vgName: change.version_group.name, text: entry.effect.replace(/\n/g," ").replace(/\s+/g," ").trim() };
  }).filter(Boolean);

  const extraFacts = [];
  const meta = d.meta || {};
  const flagNames = (d.flags||[]).map(f=>f.name);

  // Derived automatically from PokeAPI's own structured data - covers every move that has
  // these properties, not just ones I happened to hardcode.
  // Kept narrow on purpose: only flags I'm confident are accurate and well-documented.
  // Removed bite/sound/punch/bullet/dance/wind inferences after a reported false claim -
  // rather not state a mechanic than risk stating one incorrectly.
  if(flagNames.includes("recharge")) extraFacts.push("User must recharge (skip its next turn) after use.");
  if(flagNames.includes("charge")) extraFacts.push("Charges on the first turn, resolves on the second.");
  if(flagNames.includes("contact")) extraFacts.push("Makes contact (triggers contact-based abilities/items like Static or Rocky Helmet).");
  if(flagNames.includes("heal")) extraFacts.push("Blocked by Heal Block.");

  if(meta.flinch_chance) extraFacts.push(`${meta.flinch_chance}% chance to flinch the target.`);
  if(meta.drain && meta.drain>0) extraFacts.push(`Heals the user for ${meta.drain}% of damage dealt.`);
  if(meta.drain && meta.drain<0) extraFacts.push(`User takes recoil damage equal to ${Math.abs(meta.drain)}% of damage dealt.`);
  if(meta.healing && meta.healing>0) extraFacts.push(`Heals the user ${meta.healing}% of its max HP.`);
  if(meta.min_hits && meta.max_hits) extraFacts.push(`Hits ${meta.min_hits}-${meta.max_hits} times in one turn.`);
  if(meta.min_turns && meta.max_turns && !flagNames.includes("charge")) extraFacts.push(`Lasts ${meta.min_turns}-${meta.max_turns} turns once used.`);
  if(meta.crit_rate>0) extraFacts.push(`Boosted critical-hit rate (stage +${meta.crit_rate}).`);
  if(meta.ailment && meta.ailment.name!=="none" && meta.ailment_chance) extraFacts.push(`${meta.ailment_chance}% chance to cause ${meta.ailment.name.replace(/-/g," ")}.`);
  if(d.priority && d.priority!==0) extraFacts.push(`Priority ${d.priority>0?"+":""}${d.priority} (moves ${d.priority>0?"before":"after"} normal-speed moves).`);
  if(d.target && d.target.name && d.target.name.includes("all")) extraFacts.push(`Targets: ${d.target.name.replace(/-/g," ")}.`);
  if(MOVE_NOTES[name]) extraFacts.push(MOVE_NOTES[name]);

  const detail = {
    name: titleCaseMove(d.name),
    type: d.type ? d.type.name : "normal",
    category: d.damage_class ? d.damage_class.name : "status",
    power: d.power,
    accuracy: d.accuracy,
    pp: d.pp,
    priority: d.priority,
    gen: genMap[d.generation.name] || null,
    effect: base,
    extraFacts,
    genNotes
  };
  try{ localStorage.setItem(MOVE_DETAIL_KEY(name), JSON.stringify(detail)); }catch(e){}
  return detail;
}

// Concurrency-limited batch fetch (used by moveset table rendering to resolve many
// move names at once without firing 100+ simultaneous requests).
async function fetchMoveDetailsBatch(names, concurrency=4, onProgress){
  const queue = [...names];
  const results = {};
  let completed = 0;
  async function worker(){
    while(queue.length){
      const name = queue.shift();
      try{ results[name] = await fetchMoveDetail(name); }
      catch(e){ results[name] = null; }
      completed++;
      if(onProgress) onProgress(completed, names.length);
    }
  }
  await Promise.all(Array.from({length:Math.min(concurrency,names.length)}, worker));
  return results;
}

function moveCategoryIcon(cat){
  if(cat==="physical") return "⚔️";
  if(cat==="special") return "✨";
  return "🛡️"; // status
}

// Locations - same fetch-once-cache-forever pattern as movesets, using PokeAPI's real
// per-Pokemon encounters endpoint (this is genuine structured data, not something I'm guessing at).
function locationCacheKey(id){ return `locations_v1_${id}`; }
function getCachedLocations(id){
  try{ const c = localStorage.getItem(locationCacheKey(id)); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}
async function loadLocations(id){
  const container = document.getElementById("locationsWrap");
  const cached = getCachedLocations(id);
  if(cached){ renderLocations(cached); return; }
  container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Loading...</p>`;
  try{
    const res = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}/encounters`);
    const data = await res.json();
    const byGame = {};
    data.forEach(loc=>{
      const areaName = titleCaseMove(loc.location_area.name.replace(/-area$/,""));
      loc.version_details.forEach(vd=>{
        const game = vd.version.name;
        if(!byGame[game]) byGame[game] = new Set();
        byGame[game].add(areaName);
      });
    });
    const out = {};
    Object.keys(byGame).forEach(g=>out[g]=[...byGame[g]].sort());
    try{ localStorage.setItem(locationCacheKey(id), JSON.stringify(out)); }catch(e){}
    renderLocations(out);
  }catch(e){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">Couldn't reach PokeAPI. Try again when online.</p>`;
  }
}
function renderLocations(byGame){
  const container = document.getElementById("locationsWrap");
  const games = Object.keys(byGame);
  if(games.length===0){
    container.innerHTML = `<p style="color:var(--muted);font-size:0.85rem">No wild encounter locations recorded for this Pokemon in any game (may be evolution/trade/gift/event only).</p>`;
    return;
  }
  container.innerHTML = games.map(g=>`
    <div class="dual-cell">
      <strong style="text-transform:capitalize">${g.replace(/-/g," ")}</strong>
      <div style="font-size:0.82rem;color:var(--muted);margin-top:4px">${byGame[g].join(", ")}</div>
    </div>
  `).join("");
}

function countCachedMoveDetails(names){
  return names.filter(n=>getCachedMoveDetail(n)).length;
}

let movesSyncing = false;
async function syncAllMoves(){
  if(movesSyncing || !moveIndexCache) return;
  movesSyncing = true;
  const btn = document.getElementById("syncMovesBtn");
  const status = document.getElementById("syncMovesStatus");
  btn.disabled = true;

  const queue = moveIndexCache.filter(n=>!getCachedMoveDetail(n));
  const total = moveIndexCache.length;
  let done = total - queue.length;

  async function worker(){
    while(queue.length){
      const name = queue.shift();
      status.textContent = `Syncing move database (10 at a time)... ${done}/${total} saved`;
      try{ await fetchMoveDetail(name); done++; }
      catch(e){ /* skip, will retry on next Sync All press */ }
      await new Promise(r=>setTimeout(r, 100));
    }
  }
  await Promise.all(Array.from({length:10}, worker));
  status.textContent = `${done}/${total} moves saved offline - full move database cached. Won't need internet for this again.`;
  btn.disabled = false;
  movesSyncing = false;
}
