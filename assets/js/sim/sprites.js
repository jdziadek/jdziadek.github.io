// Atlas loading (plan 8). Images decode before use; the map comes from sprites.json.
let meta = null;
const cache = {};
export async function loadMeta() {
  if (!meta) meta = await (await fetch('/assets/sprites/sprites.json')).json();
  return meta;
}
export function loadImage(name) {
  if (!cache[name]) cache[name] = new Promise((res, rej) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => (im.decode ? im.decode().catch(() => {}).then(() => res(im)) : res(im)); im.onerror = rej;
    im.src = `/assets/sprites/${name}.webp`;
  });
  return cache[name];
}
export async function loadAtlases(names) {
  const m = await loadMeta();
  const imgs = await Promise.all(names.map(loadImage));
  const out = { meta: m };
  names.forEach((n, i) => { out[n] = imgs[i]; });
  return out;
}
