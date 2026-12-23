/* Finished games outside the board: reading PGN, saved reviews and backups. No interface, so Node can test it.
   Everything that comes from a file or from pasted text is checked here before the app uses it. */
function GameFiles(E, { whys, bots }) {
  const MAX = 200, PLIES = 2000;
  // a saved review stores each rating as its position in this list: add new ones at the end only
  const KINDS = ['brilliant', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'blunder'];
  const num = x => typeof x === 'number' && Number.isFinite(x), obj = x => x && typeof x === 'object' && !Array.isArray(x);
  const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/, DATE = /^\d{4}\.\d\d\.\d\d$/;
  const idOf = x => x.gid || 'w' + x.when;

  /* ---------- FEN and PGN ---------- */
  // a FEN gives { start, moves: [] }, a PGN a finished game for the archive (mode 'pgn')
  function read(txt) {
    txt = txt.trim(); if (!txt) throw new Error('Paste a FEN or a PGN first.');
    if (/^[1-8pnbrqkPNBRQK]+(\/[1-8pnbrqkPNBRQK]+){7}/.test(txt)) return { start: new E.Game(txt).fen(), moves: [] };
    const tag = n => (new RegExp(`^\\s*\\[${n}\\s+"((?:[^"\\\\\\n]|\\\\.)*)"\\s*\\]`, 'im').exec(txt)?.[1] || '').replace(/\\(.)/g, '$1').trim();
    if ((txt.match(/^\s*\[White\s+"/gim) || []).length > 1) throw new Error('The text has more than one game. Paste one at a time.');
    let body = txt.replace(/^\s*\[\w+\s+"[^\n]*\]\s*$/gm, '').replace(/\{[^}]*\}/g, ' ').replace(/;[^\n]*/g, ' ');
    while (/\([^()]*\)/.test(body)) body = body.replace(/\([^()]*\)/g, ' ');
    const RES = /^(1-0|0-1|1\/2-1\/2|\*)$/, all = body.replace(/\$\d+/g, ' ').replace(/\d+\.(\.\.)?/g, ' ').replace(/…/g, ' ').split(/\s+/).filter(t => t && !/^[!?]+$/.test(t));
    const g = new E.Game(tag('FEN') || E.START), start = g.fen(), moves = [];
    for (const t of all.filter(t => !RES.test(t))) {
      const m = g.parse(t); if (!m) throw new Error(`Unrecognized move: ${t.slice(0, 20)}`);
      if (moves.length >= PLIES) throw new Error('The game is too long.'); moves.push(g.uci(m)); g.play(m);
    }
    if (!moves.length) throw new Error('No moves found in the text.');
    const res = [tag('Result'), all.at(-1)].find(r => RES.test(r) && r !== '*') || '*', st = g.status(), result = { winner: { '1-0': 'w', '0-1': 'b' }[res] || null, why: res === '*' ? 'open' : 'pgn' };
    if (st?.type === 'mate') { result.winner = 'wb'[st.winner]; result.why = 'mate'; }
    else if (st && (st.type === 'stalemate' || res === '1/2-1/2')) { result.winner = null; result.why = st.type; }
    const who = (n, d) => { const t = tag(n).slice(0, 60); return !t || t === '?' ? d : t; }, elo = n => /^\d{3,4}$/.test(tag(n)) ? +tag(n) : null;
    return { mode: 'pgn', start, moves, result, names: [who('White', 'White'), who('Black', 'Black')], elos: [elo('WhiteElo'), elo('BlackElo')], date: DATE.test(tag('Date')) ? tag('Date') : null };
  }

  /* ---------- saved reviews ---------- */
  // evals: [cp, mate, best move, its SAN] for each position, or [cp] once the game is over
  const pack = v => ({ e: v.evals.map(x => x.end ? [x.cp] : [x.cp, x.mate || 0, x.best, x.san]), m: v.marks.map(k => KINDS.indexOf(k)).join(''), a: v.acc.map(x => x == null ? null : Math.round(x * 10) / 10) });
  function unpack(r, plies) {
    if (!obj(r) || !Array.isArray(r.e) || r.e.length !== plies + 1 || typeof r.m !== 'string' || r.m.length !== plies || !/^[0-8]*$/.test(r.m) || !Array.isArray(r.a) || r.a.length !== 2 || !r.a.every(x => x === null || num(x))) return null;
    if (!r.e.every(x => Array.isArray(x) && num(x[0]) && (x.length === 1 || num(x[1]) && UCI.test(x[2]) && /^[\w+#=-]{2,10}$/.test(x[3])))) return null;
    return { evals: r.e.map(x => x.length === 1 ? { end: true, cp: x[0] } : { cp: x[0], mate: x[1] || undefined, best: x[2], san: x[3] }), marks: [...r.m].map(i => KINDS[i]), acc: r.a };
  }

  /* ---------- backup ---------- */
  // copies only the known fields of an archived game, or returns null if the game makes no sense
  function clean(x) {
    try {
      const r = x.result, mode = x.mode;
      if (!['bot', 'local', 'online', 'pgn'].includes(mode) || !obj(r) || ![null, 'w', 'b'].includes(r.winner) || !whys.includes(r.why) || !num(x.when) || !Array.isArray(x.moves) || x.moves.length > PLIES) return null;
      if (mode === 'bot' && !(Number.isInteger(x.bot) && x.bot >= 0 && x.bot < bots)) return null;
      const pair = v => Array.isArray(v) && v.length === 2 && v.every(n => num(n) && n >= 0), tc = pair(x.tc) ? [...x.tc] : null, g = new E.Game(x.start), start = g.fen();
      const moves = x.moves.map(m => {
        const u = m.uci || m, k = g.find(u); if (!k) throw 0; g.play(k);
        if (tc && !pair(m.clk)) throw 0; return pair(m.clk) ? { uci: u, clk: [...m.clk] } : u;
      });
      const o = { mode, bot: mode === 'bot' ? x.bot : null, me: x.me === 'b' ? 'b' : 'w', tc, rated: !!x.rated, start, when: x.when, result: { winner: r.winner, why: r.why }, moves };
      if (num(r.delta) && ['bullet', 'blitz', 'rapid'].includes(r.cat)) { o.result.delta = r.delta; o.result.cat = r.cat; }
      if (typeof x.gid === 'string' && /^[\w-]{1,60}$/.test(x.gid)) o.gid = x.gid;
      if (mode === 'pgn') { o.names = [0, 1].map(i => String(x.names?.[i] || ['White', 'Black'][i]).slice(0, 60)); o.elos = [0, 1].map(i => num(x.elos?.[i]) ? x.elos[i] : null); o.date = DATE.test(x.date) ? x.date : null; o.side = x.side === 'w' || x.side === 'b' ? x.side : null; }
      if (unpack(x.review, moves.length)) o.review = { e: x.review.e, m: x.review.m, a: x.review.a };
      return o;
    } catch { return null; }
  }
  const backup = (hist, elo, train = {}) => JSON.stringify({ app: 'openchess', version: 1, saved: Date.now(), elo, hist, train });
  // Adds the games that are missing here. The ratings come from whichever side played the latest rated game.
  function restore(txt, hist, elo) {
    let o; try { o = JSON.parse(txt); } catch { }
    if (o?.app !== 'openchess' || !Array.isArray(o.hist)) throw new Error('This file is not an Open Chess backup.');
    if (o.version !== 1) throw new Error('This backup comes from a newer version of Open Chess.');
    const mine = new Map(hist.map(x => [idOf(x), x])), list = o.hist.slice(0, 1000).map(clean), good = list.filter(Boolean); let added = 0;
    for (const x of good) { const y = mine.get(idOf(x)); if (!y) { mine.set(idOf(x), x); added++; } else if (!y.review && x.review && y.moves.length === x.moves.length) mine.set(idOf(x), { ...y, review: x.review }); }
    const latest = h => Math.max(0, ...h.filter(x => x.result.delta != null).map(x => x.when)), next = { ...elo };
    const newer = latest(good) > latest(hist); if (newer) for (const k in next) if (num(o.elo?.[k])) next[k] = Math.round(Math.max(100, Math.min(4000, o.elo[k])));
    return { hist: [...mine.values()].sort((a, b) => b.when - a.when).slice(0, MAX), elo: next, added, bad: list.length - good.length, rated: newer, train: o.train };
  }
  return { MAX, KINDS, idOf, read, pack, unpack, clean, backup, restore };
}
if (typeof module !== 'undefined') module.exports = GameFiles;
