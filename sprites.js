// Sprite URLs - point directly at PokeAPI's open sprite repo (images load from their CDN,
// not bundled into the app). Cached offline by the service worker after first view.
function spriteUrl(id){
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;
}
function artworkUrl(id){
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}
function iconUrl(id){
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-viii/icons/${id}.png`;
}
function spriteImg(id, cls, size){
  const s = size||32;
  return `<img src="${iconUrl(id)}" class="${cls||''}" style="height:${s}px;width:${s}px;object-fit:contain;flex-shrink:0" loading="lazy" onerror="this.onerror=null;this.src='${spriteUrl(id)}';this.style.objectFit='contain'" alt="">`;
}
