// Phase 2: National Dex index. One cheap call gets every species' id+name (no stats/types -
// those stay lazy per-Pokemon, same as Phase 1). Reads the real count from PokeAPI's own
// response rather than assuming a number, since that number changes as new games are added.

const NATIONAL_INDEX_KEY = "national_index_v1";
let NATIONAL_INDEX = null; // [{id, name}] once loaded

function getCachedNationalIndex(){
  try{ const c = localStorage.getItem(NATIONAL_INDEX_KEY); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}

async function fetchNationalIndex(){
  const cached = getCachedNationalIndex();
  if(cached){ NATIONAL_INDEX = cached; return cached; }
  const res = await fetch("https://pokeapi.co/api/v2/pokemon-species?limit=2000");
  if(!res.ok) throw new Error("national index fetch failed");
  const data = await res.json();
  const list = data.results.map(r=>{
    const id = Number(r.url.match(/\/(\d+)\//)[1]);
    return {id, name: titleCaseMove(r.name)};
  }).sort((a,b)=>a.id-b.id);
  try{ localStorage.setItem(NATIONAL_INDEX_KEY, JSON.stringify(list)); }catch(e){}
  NATIONAL_INDEX = list;
  return list;
}

// Merges the National Index with whatever's already cached/static, for the Dex list.
// Falls back to the 151-entry static list if the index hasn't loaded (offline-first).
function getDexEntries(){
  if(NATIONAL_INDEX) return NATIONAL_INDEX;
  return POKEMON.map(p=>({id:p.id, name:p.name}));
}
