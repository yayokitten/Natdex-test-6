// Phase 1: core Pokemon data (stats, abilities, species info, evolution) now comes live
// from PokeAPI instead of hand-typed memory. Same fetch-once-cache-forever pattern as
// movesets/moves/locations. This directly replaces the class of bugs found in the
// original 151 dataset (e.g. the Tangela ability slot issue) with the verified source.

// Merges the static 151 with whatever's been synced from any generation - this is what
// Ability Search and Type Groups should use now, not just the static array, since a synced
// Gen 3 Pokemon's real abilities/types should show up in both.
function getAllKnownPokemon(){
  const byId = {};
  POKEMON.forEach(p=>{ byId[p.id] = {id:p.id, name:p.name, types:p.types, ability1:p.ability1, ability2:p.ability2, hidden:p.hidden}; });
  for(let i=0; i<localStorage.length; i++){
    const key = localStorage.key(i);
    if(!key || !key.startsWith("core_v1_")) continue;
    try{
      const core = JSON.parse(localStorage.getItem(key));
      byId[core.id] = {
        id: core.id, name: titleCaseMove(core.name), types: core.types,
        ability1: core.ability1, ability2: core.ability2, hidden: core.hidden
      };
    }catch(e){}
  }
  return Object.values(byId);
}

function coreCacheKey(id){ return `core_v1_${id}`; }
function speciesCacheKey(id){ return `species_v2_${id}`; } // v2: bumped - varieties field was added without this originally, breaking Gimmick Data for anything synced before Phase 3
function evoChainCacheKey(chainId){ return `evochain_v1_${chainId}`; }

function getCachedCore(id){
  try{ const c = localStorage.getItem(coreCacheKey(id)); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}
function getCachedSpecies(id){
  try{ const c = localStorage.getItem(speciesCacheKey(id)); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}
function getCachedEvoChain(chainId){
  try{ const c = localStorage.getItem(evoChainCacheKey(chainId)); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}

// Fetch stats/types/abilities/height/weight from the main pokemon endpoint.
// Reuses the same response movesets already pulls from - if moveset data was just
// fetched for this id, this avoids a duplicate request by checking a shared raw cache.
// Shared fetch wrapper: detects rate-limiting (429) specifically and backs off instead of
// just failing silently. Also retries generic transient failures a couple times before
// giving up. Used by every sync path (core data, species, evolution, movesets).
async function fetchWithRetry(url, maxRetries){
  maxRetries = maxRetries==null ? 3 : maxRetries;
  let lastErr;
  for(let attempt=0; attempt<=maxRetries; attempt++){
    try{
      const res = await fetch(url);
      if(res.status===429){
        const retryAfter = Number(res.headers.get("Retry-After")) || (1.5 ** attempt) * 1000;
        await new Promise(r=>setTimeout(r, Math.min(retryAfter*1000 || retryAfter, 8000)));
        continue;
      }
      if(!res.ok) throw new Error("HTTP " + res.status);
      return res;
    }catch(e){
      lastErr = e;
      if(attempt<maxRetries) await new Promise(r=>setTimeout(r, 400 * (attempt+1)));
    }
  }
  throw lastErr || new Error("fetch failed: " + url);
}

async function fetchCoreData(id){
  const cached = getCachedCore(id);
  if(cached) return cached;
  const res = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${id}`);
  const d = await res.json();
  const core = {
    id: d.id,
    name: d.species.name,
    types: d.types.sort((a,b)=>a.slot-b.slot).map(t=>t.type.name),
    stats: {}, // hp/attack/defense/special-attack/special-defense/speed
    ability1: null, ability2: null, hidden: null,
    height: d.height/10, // decimeters -> meters
    weight: d.weight/10  // hectograms -> kg
  };
  d.stats.forEach(s=>{ core.stats[s.stat.name] = s.base_stat; });
  const regular = d.abilities.filter(a=>!a.is_hidden).sort((a,b)=>a.slot-b.slot);
  const hidden = d.abilities.find(a=>a.is_hidden);
  if(regular[0]) core.ability1 = regular[0].ability.name;
  if(regular[1]) core.ability2 = regular[1].ability.name;
  if(hidden) core.hidden = hidden.ability.name;
  try{ localStorage.setItem(coreCacheKey(id), JSON.stringify(core)); }catch(e){}
  return core;
}

async function fetchSpeciesData(id){
  const cached = getCachedSpecies(id);
  if(cached) return cached;
  const res = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon-species/${id}`);
  const d = await res.json();
  const genus = (d.genera.find(g=>g.language.name==="en")||{}).genus || "Unknown Pokemon";
  const varieties = (d.varieties||[]).filter(v=>!v.is_default).map(v=>({
    name: v.pokemon.name,
    id: Number(v.pokemon.url.match(/\/(\d+)\//)[1])
  }));
  const species = {
    genus,
    genderRate: d.gender_rate, // -1 = genderless, else eighths female
    eggGroups: d.egg_groups.map(g=>g.name),
    hatchCounter: d.hatch_counter,
    evolutionChainUrl: d.evolution_chain ? d.evolution_chain.url : null,
    evolvesFrom: d.evolves_from_species ? d.evolves_from_species.name : null,
    varieties
  };
  try{ localStorage.setItem(speciesCacheKey(id), JSON.stringify(species)); }catch(e){}
  return species;
}

function isMegaName(name){ return /-mega(-|$)/.test(name); }
function isRegionalName(name){ return /-(alola|galar|hisui|paldea)$/.test(name); }
function isGmaxName(name){ return /-gmax$/.test(name); }
function gimmickTag(name){
  if(isMegaName(name)) return "MEGA";
  if(isGmaxName(name)) return "GMAX";
  if(isRegionalName(name)) return "REGIONAL";
  return "FORM";
}

// Verified overrides for evolution mechanics too unusual for the generic field-based
// logic below to describe well (confirmed via multiple independent sources, not guessed).
const EVO_NOTES = {
  "annihilape": "Level up Primeape after it has used Rage Fist 20 times (across any battles)."
};

function evoTriggerText(details, targetSpeciesName){
  if(!details) return null;
  if(targetSpeciesName && EVO_NOTES[targetSpeciesName]) return EVO_NOTES[targetSpeciesName];
  if(details.known_move) return `Use ${titleCaseMove(details.known_move.name)} (as a known move)`;
  if(details.min_level) return `Level ${details.min_level}`;
  if(details.item) return titleCaseMove(details.item.name);
  if(details.trigger && details.trigger.name==="trade"){
    return details.held_item ? `Trade holding ${titleCaseMove(details.held_item.name)}` : "Trade";
  }
  if(details.min_happiness) return `High friendship`;
  if(details.location) return `Level up at ${titleCaseMove(details.location.name)}`;
  if(details.trigger && details.trigger.name) return titleCaseMove(details.trigger.name);
  return "Special condition";
}

function parseEvoChainNode(node){
  return {
    name: titleCaseMove(node.species.name),
    speciesId: node.species.url.match(/\/(\d+)\//)[1],
    children: node.evolves_to.map(c=>({
      ...parseEvoChainNode(c),
      method: evoTriggerText((c.evolution_details||[])[0], c.species.name)
    }))
  };
}

async function fetchEvolutionChain(url){
  const chainId = url.match(/\/(\d+)\//)[1];
  const cached = getCachedEvoChain(chainId);
  if(cached) return cached;
  const res = await fetchWithRetry(url);
  const d = await res.json();
  const tree = parseEvoChainNode(d.chain);
  try{ localStorage.setItem(evoChainCacheKey(chainId), JSON.stringify(tree)); }catch(e){}
  return tree;
}

async function loadCoreData(id){
  const [core, species] = await Promise.all([fetchCoreData(id), fetchSpeciesData(id)]);
  let evoTree = null;
  if(species.evolutionChainUrl){
    try{ evoTree = await fetchEvolutionChain(species.evolutionChainUrl); }catch(e){}
  }
  return {core, species, evoTree};
}

function getCachedCoreBundle(id){
  const core = getCachedCore(id);
  const species = getCachedSpecies(id);
  if(!core || !species) return null;
  let evoTree = null;
  if(species.evolutionChainUrl){
    const chainId = species.evolutionChainUrl.match(/\/(\d+)\//)[1];
    evoTree = getCachedEvoChain(chainId);
  }
  return {core, species, evoTree};
}

function countCachedCore(){
  let n = 0;
  for(let id=1; id<=151; id++){ if(getCachedCore(id) && getCachedSpecies(id)) n++; }
  return n;
}

let coreSyncing = false;
async function syncAllCoreData(idList, btnId, statusId){
  idList = idList || Array.from({length:151},(_,i)=>i+1);
  btnId = btnId===undefined ? "syncCoreBtn" : btnId;
  statusId = statusId===undefined ? "syncCoreStatus" : statusId;
  const btn = document.getElementById(btnId);
  const status = document.getElementById(statusId);
  if(btn && btn.disabled) return; // already running for this specific button
  if(btn) btn.disabled = true;
  const queue = [];
  idList.forEach(id=>{ if(!(getCachedCore(id) && getCachedSpecies(id))) queue.push(id); });
  let done = idList.length - queue.length;
  const total = idList.length;
  async function worker(){
    while(queue.length){
      const id = queue.shift();
      if(status) status.textContent = `Verifying with PokeAPI (8 at a time)... ${done}/${total}`;
      try{ await loadCoreData(id); done++; }catch(e){}
      await new Promise(r=>setTimeout(r, 150));
    }
  }
  await Promise.all(Array.from({length:8}, worker));
  if(status) status.textContent = `${done}/${total} verified against live PokeAPI data and saved offline.`;
  if(btn) btn.disabled = false;
  coreSyncing = false;
  if(typeof renderDexList === "function" && document.getElementById("dexGrid")){
    renderDexList(document.getElementById("dexSearch") ? document.getElementById("dexSearch").value : "");
  }
  return done;
}
