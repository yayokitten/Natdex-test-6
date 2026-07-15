// Phase 4: browse the Encyclopedia by generation instead of one flat 1000+ list.
// Also the fix for the "why only 300" question - each generation is naturally a sane size.

const GEN_LIST_KEY = "gen_list_v1";
function genSpeciesKey(genId){ return `gen_species_v1_${genId}`; }

function getCachedGenList(){
  try{ const c = localStorage.getItem(GEN_LIST_KEY); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}
function getCachedGenSpecies(genId){
  try{ const c = localStorage.getItem(genSpeciesKey(genId)); return c ? JSON.parse(c) : null; }catch(e){ return null; }
}

async function fetchGenerationsList(){
  const cached = getCachedGenList();
  if(cached) return cached;
  const res = await fetchWithRetry("https://pokeapi.co/api/v2/generation?limit=50");
  const data = await res.json();
  const list = data.results.map(r=>({
    id: Number(r.url.match(/\/(\d+)\//)[1]),
    name: r.name
  })).sort((a,b)=>a.id-b.id);
  try{ localStorage.setItem(GEN_LIST_KEY, JSON.stringify(list)); }catch(e){}
  return list;
}

async function fetchGenerationSpecies(genId){
  const cached = getCachedGenSpecies(genId);
  if(cached) return cached;
  const res = await fetchWithRetry(`https://pokeapi.co/api/v2/generation/${genId}`);
  const d = await res.json();
  const species = d.pokemon_species.map(s=>({
    id: Number(s.url.match(/\/(\d+)\//)[1]),
    name: titleCaseMove(s.name)
  })).sort((a,b)=>a.id-b.id);
  const out = {region: d.main_region ? d.main_region.name : null, species};
  try{ localStorage.setItem(genSpeciesKey(genId), JSON.stringify(out)); }catch(e){}
  return out;
}

async function syncGeneration(genId){
  const status = document.getElementById("genSyncStatus_"+genId);
  const btn = document.getElementById("genSyncBtn_"+genId);
  if(btn && btn.disabled) return;
  if(btn) btn.disabled = true;
  try{
    const {species} = await fetchGenerationSpecies(genId);
    const ids = species.map(s=>s.id);
    if(status) status.textContent = `Syncing core data for ${ids.length} Pokemon...`;
    await syncAllCoreData(ids, null, "genSyncStatus_"+genId);
    if(status) status.textContent = `Syncing movesets for ${ids.length} Pokemon...`;
    await syncAllMovesets(ids, null, "genSyncStatus_"+genId);
    if(status) status.textContent = `Done - ${ids.length} Pokemon fully synced (data + movesets), saved offline.`;
  }catch(e){
    if(status) status.textContent = "Couldn't complete sync - try again when online.";
  }
  if(btn) btn.disabled = false;
}
