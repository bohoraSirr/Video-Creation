import retime from '../public/retime.json';

// The original 44.8s cut and the revised opening-huss cut share the same total
// duration. Hardcoded overlay/world beats are authored on the old semantic
// clock; these helpers map between the two clocks at key shot/line anchors.
const anchors = retime.anchors;

function warp(x, fromKey, toKey) {
  const last = anchors[anchors.length - 1];
  if (x <= anchors[0][fromKey]) return anchors[0][toKey];
  if (x >= last[fromKey]) return last[toKey];
  for (let i = 0; i < anchors.length - 1; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (x <= b[fromKey]) {
      const p = (x - a[fromKey]) / (b[fromKey] - a[fromKey]);
      return a[toKey] + p * (b[toKey] - a[toKey]);
    }
  }
  return last[toKey];
}

export const newToOld = (t) => warp(t, 'new', 'old');
export const oldToNew = (t) => warp(t, 'old', 'new');
