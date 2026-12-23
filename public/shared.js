/* Saved data and online endings: logic with no interface, so Node can test it */

// Several tabs share one saved object. Each tab writes only the fields it changed itself;
// the fields in `live` (archive, ratings, settings) are also taken over from the other tabs.
function openStore(storage, key, D, live, oldKey) {
  const parse = k => { try { const o = JSON.parse(storage.getItem(k)); return o && typeof o === 'object' ? o : null; } catch { return null; } };
  const plain = v => v && typeof v === 'object' && !Array.isArray(v), seen = {};
  const take = (o, k) => { if (o[k]) D[k] = plain(D[k]) && plain(o[k]) && live.concat('setup').includes(k) ? { ...D[k], ...o[k] } : o[k]; };
  const first = parse(key) || oldKey && parse(oldKey);
  for (const k in D) { if (first) take(first, k); seen[k] = JSON.stringify(D[k]); }
  // returns whether another tab had changed something
  const pull = () => {
    const o = parse(key); let changed = false;
    if (o) for (const k of live) if (JSON.stringify(D[k]) === seen[k]) { take(o, k); const s = JSON.stringify(D[k]); if (s !== seen[k]) { seen[k] = s; changed = true; } }
    return changed;
  };
  const save = () => {
    pull(); const o = parse(key) || {}, out = {};
    for (const k in D) { const s = JSON.stringify(D[k]); out[k] = s === seen[k] && k in o ? o[k] : D[k]; seen[k] = s; }
    try { storage.setItem(key, JSON.stringify(out)); } catch { }
  };
  // sets a field aside in this tab only: the saved value stays for the tab that is using it
  const release = k => { const v = D[k]; D[k] = null; seen[k] = 'null'; return v; };
  // takes a released field back: from here on, clearing it in this tab clears the saved value too
  const reclaim = (k, v) => { D[k] = v; seen[k] = JSON.stringify(v); };
  return { pull, save, release, reclaim };
}

// Does the ending declared by one player count? s: who declares it, o: the other one, own: declared by this browser.
// A win on time claimed by the opponent never counts by itself: this browser reports its own flag when its clock runs out.
function endCounts(s, o, own, plies) {
  return s.end === 'resign' || s.end === 'flag' || s.end === 'claim' && own || s.end === 'agreed' && o.offer === s.m.length || s.end === 'abort' && plies < 2;
}
if (typeof module !== 'undefined') module.exports = { openStore, endCounts };
