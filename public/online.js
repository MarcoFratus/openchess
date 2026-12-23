/* Online play: what the messages mean. No interface and no network, so Node can test it.

   Each player publishes their own state, `mine`:
     m      their moves, { u: move, c: clock left }      offer  draw offer: how many moves the opponent had made
     end    how they say the game ended                  at     how many moves the whole game had at that point
     tries  how many times they claimed a win            deny   how many of the opponent's claims they turned down
     left   their own clock when they last turned one down

   A claim ('claim': your time ran out, 'left': you disappeared) is provisional. The player it is made against decides:
   they concede ('flag' or 'gone') or turn it down, and then the claimant's game resumes. Both sides end up with one result. */
const Online = (() => {
  const CLAIMS = ['claim', 'left'], CONCEDED = ['flag', 'gone'], AWAY = 60000; // absence after which the win can be claimed
  const int = (x, d) => Number.isInteger(x) && x >= 0 ? x : d;

  // data from others: keep only what has the expected shape
  const flow = v => ({
    m: (Array.isArray(v?.m) ? v.m : []).slice(0, 2000).filter(x => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(x?.u)).map(x => ({ u: x.u, c: Math.max(0, +x.c || 0) })),
    offer: Number.isInteger(v?.offer) ? v.offer : -1, end: ['resign', 'agreed', 'abort', ...CLAIMS, ...CONCEDED].includes(v?.end) ? v.end : null,
    at: int(v?.at, null), tries: int(v?.tries, 0), deny: int(v?.deny, 0), left: int(v?.left, null)
  });
  const clock = v => Array.isArray(v) && v.length === 2 && v.every(x => Number.isFinite(x) && x >= 0) ? [...v] : null;

  // s made a claim and o turned it down
  const denied = (s, o) => CLAIMS.includes(s.end) && s.tries > 0 && o.deny >= s.tries;
  // Does the ending declared by s count? own: declared by this browser. plies: moves played so far
  function counts(s, o, own, plies) {
    if (CLAIMS.includes(s.end)) return own && !denied(s, o);
    if (s.end === 'agreed') return o.offer === s.m.length;
    // an abort still counts if one move crossed it on the way
    if (s.end === 'abort') return plies < 2 || s.at !== null && s.at < 2 && plies <= 3;
    return s.end === 'resign' || CONCEDED.includes(s.end);
  }
  // The opponent claims a win: null if there is nothing to answer, otherwise whether this browser should concede.
  // clk: own clock when the claim was made, or null if it was not running. gap: how long this browser was cut off just before.
  function answer(theirs, mine, over, clk, gap) {
    if (!CLAIMS.includes(theirs.end) || theirs.tries <= mine.deny || CONCEDED.includes(mine.end)) return null;
    if (over) return false; // already ended in another way here: the opponent has to see that
    return theirs.end === 'claim' ? clk !== null && clk <= gap : gap >= AWAY * .75;
  }

  // Who is connected. The same person can be seen through several sources (the two brokers).
  function presence(now) {
    const P = new Map(), change = (p, f) => { const was = p.on.size; f(p.on); if (p.on.size) p.off = null; else if (was || p.off === undefined) p.off = now(); };
    const get = id => { let p = P.get(id); if (!p) P.set(id, p = { on: new Map(), off: undefined }); return p; };
    return {
      // conn tells connections apart: the late goodbye of an old one must not hide the new one
      set(id, src, conn, on) { if (!P.has(id) && P.size >= 200) return; change(get(id), m => { if (on) m.set(src, conn); else if (m.get(src) === conn) m.delete(src); }); },
      list(src, ids, expected) { ids.forEach(id => this.set(id, src, 0, true)); for (const id of new Set([...P.keys(), ...expected])) if (!ids.includes(id)) this.set(id, src, 0, false); },
      drop(src) { for (const p of P.values()) change(p, m => m.delete(src)); },
      // this browser was cut off: absences are counted from now
      fresh() { for (const p of P.values()) if (!p.on.size) p.off = now(); },
      away(id) { const p = P.get(id); return p && !p.on.size ? Math.max(1, now() - p.off) : 0; }, // 0: connected, or never seen
      others(ids) { let n = 0; for (const [id, p] of P) if (p.on.size && !ids.includes(id)) n++; return n; }
    };
  }
  return { AWAY, CLAIMS, CONCEDED, flow, clock, denied, counts, answer, presence };
})();
if (typeof module !== 'undefined') module.exports = Online;
