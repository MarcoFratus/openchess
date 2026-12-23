/* Practice on your own mistakes: which positions to ask and when to ask them again. No interface, so Node can test it.
   Positions come from the saved reviews. Only the answers are stored, by position:
     { l: times in a row it was solved at the first try, due: when to ask again, at: when it was answered }
     { out: 1, at }   a deeper look showed that the move was not a mistake after all */
const Trainer = (() => {
  const DAY = 864e5, SOON = 6e5, STEPS = [1, 3, 7, 21, 60]; // days before asking again; solved once more after the last, it is learned
  const MISTAKE = '7', BLUNDER = '8'; // as stored by GameFiles.KINDS
  const has = (o, k) => Object.hasOwn(o, k);

  // the side whose mistakes are the user's own, or null: nobody in two-player games, and for imported ones the user says it
  const sideOf = x => x.mode === 'bot' || x.mode === 'online' ? x.me : x.mode === 'pgn' ? x.side || null : null;
  // a new imported game: the side is known if an earlier game had the same name on the side the user played
  function guessSide(hist, names) {
    const mine = new Set(hist.filter(x => x.mode === 'pgn' && x.side).map(x => x.names[x.side === 'w' ? 0 : 1].toLowerCase())), hit = names.map(n => mine.has(n.toLowerCase()));
    return hit[0] === hit[1] ? null : hit[0] ? 'w' : 'b';
  }
  // the user's mistakes in one game: [{ id, x, i: ply, bad: blunder }]
  function mistakes(x, idOf) {
    const side = sideOf(x), m = x.review?.m, off = x.start.split(' ')[1] === 'b' ? 1 : 0, out = [];
    if (side && typeof m === 'string') for (let i = side === 'w' ? off : 1 - off; i < m.length; i += 2) if (m[i] === MISTAKE || m[i] === BLUNDER) out.push({ id: idOf(x) + ':' + i, x, i, bad: m[i] === BLUNDER });
    return out;
  }
  const learned = t => !t.out && t.l > STEPS.length;
  // what there is to do: `now` in the order to ask it (reviews first, then new blunders, then new mistakes, latest games first)
  function plan(hist, train, idOf, now) {
    const due = [], blunders = [], others = []; let later = 0, done = 0;
    for (const x of hist) for (const p of mistakes(x, idOf)) {
      const t = has(train, p.id) ? train[p.id] : null;
      if (!t) (p.bad ? blunders : others).push(p); else if (t.out) continue; else if (learned(t)) done++; else if (t.due <= now) due.push(p); else later++;
    }
    due.sort((a, b) => train[a.id].due - train[b.id].due);
    return { now: [...due, ...blunders, ...others], later, done };
  }
  // after an answer. first: solved at the first try. Solving it again before it is due changes nothing
  function grade(t, first, now) {
    if (first && t?.due > now) return t;
    const l = first ? (t?.l || 0) + 1 : 0;
    return { l, due: now + (first ? (STEPS[l - 1] || 0) * DAY : SOON), at: now };
  }
  // drops the answers about games that are no longer in the archive
  function prune(train, hist, idOf) { const ids = new Set(hist.map(idOf)); return Object.fromEntries(Object.entries(train).filter(([k]) => ids.has(k.slice(0, k.lastIndexOf(':'))))); }
  // answers from a backup: the latest one wins
  function merge(mine, theirs) {
    const out = { ...mine }, num = v => Number.isFinite(v) && v >= 0;
    if (theirs && typeof theirs === 'object') for (const [k, t] of Object.entries(theirs).slice(0, 20000)) {
      if (!/^[\w-]{1,60}:\d{1,4}$/.test(k) || !t || !num(t.at) || has(out, k) && out[k].at >= t.at) continue;
      if (t.out) out[k] = { out: 1, at: t.at }; else if (Number.isInteger(t.l) && t.l >= 0 && t.l < 100 && num(t.due)) out[k] = { l: t.l, due: t.due, at: t.at };
    }
    return out;
  }
  return { STEPS, sideOf, guessSide, mistakes, plan, grade, prune, merge };
})();
if (typeof module !== 'undefined') module.exports = Trainer;
