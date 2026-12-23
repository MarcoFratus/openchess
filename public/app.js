{
const E = ChessEngine(), $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const other = c => c === 'w' ? 'b' : 'w', ix = c => c === 'w' ? 0 : 1;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FIG = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' }, fig = s => s.replace(/[KQRBN]/g, c => FIG[c] + '\uFE0E');

/* ---------- local storage ---------- */
const KEY = 'openchess.v1';
const D = { set: { theme: 'sea', sound: true, legal: true, premove: true, queen: false, confirm: true, flip: false }, setup: { mode: 'bot', bot: 1, time: 6, color: 'w', rated: false }, elo: { bullet: 800, blitz: 800, rapid: 800 }, hist: [], train: {}, cur: null, net: null, since: null, heard: null };
let disk; try { disk = localStorage; } catch { }
const saved = openStore(disk, KEY, D, ['set', 'elo', 'hist', 'train'], 'scacchi.v1'), store = saved.save;

/* ---------- engine in a worker ---------- */
let worker, jobs = new Map(), jid = 0, noWorker = false;
const source = `const E=(${ChessEngine})();onmessage=e=>E.handle(e.data.q,r=>postMessage({id:e.data.id,r}))`;
const local = (id, q) => setTimeout(() => E.handle(q, r => jobs.get(id)?.(r)), 30);
function send(id, q) {
  if (noWorker) return local(id, q);
  if (!worker) {
    try {
      worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
      worker.onmessage = e => jobs.get(e.data.id)?.(e.data.r);
      worker.onerror = () => { noWorker = true; for (const [i, f] of jobs) local(i, f.q); };
    } catch { noWorker = true; return local(id, q); }
  }
  worker.postMessage({ id, q });
}
const ask = (q, on) => new Promise(ok => { const id = ++jid, f = r => { on?.(r); if (!r.partial) { jobs.delete(id); ok(r); } }; f.q = q; jobs.set(id, f); send(id, q); });
function cancel() { batch = null; if (jobs.size) { worker?.terminate(); worker = null; jobs.clear(); } }

/* ---------- state ---------- */
let G, view = 0, flip = false, sel = null, premoves = [], marks = new Set(), arrows = [], hintArrow = null, tab = 'new', live = null, shown = new E.Game();
const last = () => G.recs.length, atEnd = () => view === last(), turn = () => 'wb'[G.pos.side];
const fenAt = i => i ? G.recs[i - 1].fen : G.start, ucis = (n = last()) => G.recs.slice(0, n).map(r => r.uci);
const duel = () => G.mode === 'bot' || G.mode === 'online';
const playing = () => !G.result && !['free', 'watch', 'train'].includes(G.mode);
const running = () => !G.result && G.mode !== 'free' && G.tc && last() > 0;
const timeLeft = c => Math.max(0, G.clk[ix(c)] - (running() && turn() === c ? performance.now() - G.t0 : 0));
const cat = tc => { const s = tc[0] + 40 * tc[1]; return s < 180 ? 'bullet' : s < 600 ? 'blitz' : 'rapid'; };
const CATN = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid' };

function create(o) {
  if (net?.on && o.mode !== 'online' && o.mode !== 'watch') leave(); cancel(); T = null;
  G = { mode: 'local', start: E.START, bot: null, me: 'w', tc: null, rated: false, result: null, review: null, when: Date.now(), recs: [], ...o };
  G.pos = new E.Game(G.start); G.clk = G.tc ? [G.tc[0] * 1000, G.tc[0] * 1000] : [0, 0];
  const mv = G.moves || []; delete G.moves;
  for (const u of mv) { const m = G.pos.find(u.uci || u); if (!m) break; record(m, u.clk); }
  if (o.clk) G.clk = o.clk;
  G.t0 = performance.now(); view = last(); flip = duel() && G.me === 'b';
  sel = null; premoves = []; marks.clear(); arrows = []; hintArrow = null; live = null;
  closeAll();
}
function record(m, clk) {
  const uci = G.pos.uci(m), san = G.pos.san(m); G.pos.play(m);
  G.recs.push({ uci, san, fen: G.pos.fen(), clk: clk || [...G.clk] });
}
function newGame() {
  leave();
  const s = D.setup, tc = TIMES[s.time], me = s.color === 'r' ? 'wb'[Math.random() * 2 | 0] : s.color;
  create(s.mode === 'bot' ? { mode: 'bot', bot: s.bot, me, tc: tc ? [tc[1], tc[2]] : null, rated: !!(s.rated && tc) } : { mode: 'local', tc: tc ? [tc[1], tc[2]] : null });
  saveCur(); show('game'); sound('start'); botTurn();
}
function saveCur() {
  D.cur = playing() && !G.idle && G.mode !== 'online' ? { mode: G.mode, bot: G.bot, me: G.me, tc: G.tc, rated: G.rated, start: G.start, when: G.when, moves: G.recs.map(({ uci, clk }) => ({ uci, clk })), clk: [timeLeft('w'), timeLeft('b')] } : null;
  store();
}

/* ---------- game flow ---------- */
function commit(uci, quick) {
  if (G.mode === 'train') return attempt(uci);
  if (G.mode === 'free' && !atEnd()) { G.pos = new E.Game(G.start); const keep = ucis(view); G.recs = []; keep.forEach(u => record(G.pos.find(u))); G.review = null; }
  const m = G.pos.find(uci); if (!m) return false;
  const c = turn(), i = ix(c);
  if (running()) {
    const left = quick ? G.clk[i] - 100 : timeLeft(c);
    if (left <= 0) { G.clk[i] = 0; flagFall(c); return false; }
    G.clk[i] = left + G.tc[1] * 1000;
  }
  const first = G.idle; G.idle = false; G.turnId = {};
  record(m); G.t0 = performance.now(); view = last(); sel = null; marks.clear(); arrows = []; hintArrow = null;
  const st = G.pos.status(); moveSound(m, st);
  if (G.mode === 'online') { G.mine.m.push({ u: uci, c: Math.round(G.clk[i]) }); mark(); push(); }
  if (st && playing()) return finish(st.type === 'mate' ? c : null, st.type), true;
  if (G.mode === 'local' && D.set.flip) flip = turn() === 'b';
  saveCur(); first ? show('game') : render(); botTurn();
  if (duel() && turn() === G.me) runPremove();
  if (G.mode === 'free') analyse();
  return true;
}
function moveSound(m, st) { sound(st || G.pos.check() ? 'check' : E.flag(m) === 2 ? 'castle' : E.cap(m) ? 'cap' : 'move'); }
function runPremove() {
  if (!premoves.length) return;
  const p = premoves.shift(), u = [p.from + p.to, p.from + p.to + 'q'].find(x => G.pos.find(x));
  if (u) { const rest = premoves; const g = G; setTimeout(() => { if (g === G && !G.result) { premoves = rest; commit(u, true); } }, 60); }
  else { premoves = []; render(); }
}
async function botTurn() {
  if (G.mode !== 'bot' || G.result || turn() === G.me) return;
  const g = G, n = last(), id = G.turnId = {}, t = performance.now(), bot = BOTS[G.bot], left = G.tc ? timeLeft(turn()) : 6e5;
  let u = null;
  if (G.start === E.START && G.bot > 0 && n < 14 && Math.random() < .9) { // opening book
    const sans = G.recs.map(r => r.san), next = OPENINGS.filter(o => o.moves.length > n && sans.every((s, i) => o.moves[i] === s)).map(o => o.moves[n]);
    if (next.length) u = G.pos.uci(G.pos.parse(next[Math.random() * next.length | 0]));
  }
  const cap = Math.max(20, left / 30);
  if (!u) u = (await ask({ type: 'bot', start: g.start, moves: ucis(), level: { ...bot.level, ms: Math.min(bot.level.ms || 400, cap) } })).move;
  // human-like pause, scaled to the time left
  const pause = Math.min(400 + Math.random() * 1100, left / 45) - (performance.now() - t);
  setTimeout(() => { if (g === G && !g.result && g.turnId === id) commit(u); }, Math.max(0, pause));
}
const WHY = { mate: 'by checkmate', resign: 'by resignation', time: 'on time', stalemate: 'by stalemate', repetition: 'by threefold repetition', fifty: 'by the 50-move rule', material: 'by insufficient material', agreed: 'by agreement', left: 'by abandonment', abort: 'game aborted', timeweak: 'by timeout: the opponent has no mating material', pgn: 'imported', open: 'imported, no result' };
const F = GameFiles(E, { whys: Object.keys(WHY), bots: BOTS.length });
function finish(winner, why) {
  if (G.result) return; saved.pull();
  if (running() && why !== 'time' && why !== 'timeweak') G.clk[ix(turn())] = timeLeft(turn());
  G.result = { winner, why }; premoves = []; sel = null; cancel();
  if (G.mode === 'online') { D.since = null; }
  if (why === 'abort') { store(); preview(); show('new'); return toast('Game aborted.'); }
  if (G.rated && G.mode === 'bot') {
    const k = cat(G.tc), s = winner ? +(winner === G.me) : .5, d = Math.round(32 * (s - 1 / (1 + 10 ** ((BOTS[G.bot].elo - D.elo[k]) / 400))));
    D.elo[k] = Math.max(100, D.elo[k] + d); G.result.delta = d; G.result.cat = k;
  }
  if (G.mode !== 'watch' && (!G.gid || !D.hist.some(x => x.gid === G.gid))) D.hist.unshift({ mode: G.mode, gid: G.gid, bot: G.bot, me: G.me, tc: G.tc, rated: G.rated, start: G.start, when: G.when, result: G.result, moves: G.recs.map(({ uci, clk }) => ({ uci, clk })) });
  D.hist.length = Math.min(F.MAX, D.hist.length); saveCur();
  sound('end'); view = last(); render(); overDialog();
}
function flagFall(c) {
  if (G.mode === 'watch') return clocks(); // the players decide
  if (G.mode === 'online') { // each side reports its own flag; if the opponent vanished, the win can be claimed after 8 s
    if (c === G.me) { G.clk[ix(c)] = 0; setEnd('flag'); } else if (net?.up && Date.now() - net.gapAt > 3000 && performance.now() - G.t0 - G.clk[ix(c)] > 8000) setEnd('claim');
    return clocks();
  }
  const w = other(c); G.pos.weak(ix(w)) ? finish(null, 'timeweak') : finish(w, 'time'); }
function resultText(r = G.result, g = G) {
  if (g.mode === 'pgn') return [r.winner ? r.winner === 'w' ? 'White wins' : 'Black wins' : r.why === 'open' ? 'No result' : 'Draw', ['pgn', 'open'].includes(r.why) ? '' : WHY[r.why]];
  if (!r.winner) return ['Draw', WHY[r.why]];
  return [g.mode === 'bot' || g.mode === 'online' ? (r.winner === g.me ? 'You won' : 'You lost') : r.winner === 'w' ? 'White wins' : 'Black wins', WHY[r.why]];
}
function takeback() {
  if (G.result || G.rated || !last()) return;
  const n = G.mode === 'bot' && turn() === G.me ? 2 : 1; if (last() < n) return;
  cancel(); G.turnId = {}; for (let i = 0; i < n; i++) { G.pos.undo(); G.recs.pop(); }
  if (G.tc) G.clk = last() ? [...G.recs.at(-1).clk] : [G.tc[0] * 1000, G.tc[0] * 1000];
  G.t0 = performance.now(); view = last(); premoves = []; sel = null; hintArrow = null; if (G.mode === 'local' && D.set.flip) flip = turn() === 'b';
  saveCur(); render(); botTurn();
}
async function hint() {
  const g = G, n = last(); $('#status').textContent = 'Looking for a good move…';
  const r = await ask({ type: 'eval', start: G.start, moves: ucis(), ms: 600 });
  if (g === G && last() === n) { hintArrow = r.best; view = n; render(); $('#status').textContent = `Hint: ${fig(r.san)}`; }
}
async function offerDraw() {
  if (G.mode === 'local') return confirmBox('Draw?', `${turn() === 'w' ? 'White' : 'Black'} offers a draw. Does the opponent accept?`, 'Accept', () => finish(null, 'agreed'));
  if (G.mode === 'online') { if (offered()) return setEnd('agreed'); if (G.mine.offer === G.theirs.m.length) return toast('You already offered a draw.'); G.mine.offer = G.theirs.m.length; push(); return toast('Draw offered.'); }
  if (G.offered >= last() - 8) return toast('You offered a draw just recently.');
  const g = G; G.offered = last();
  const r = await ask({ type: 'eval', start: G.start, moves: ucis(), ms: 400 }); if (g !== G || G.result) return;
  const his = r.cp * (G.me === 'w' ? -1 : 1);
  if (his < -120 || last() > 50 && Math.abs(his) < 40) finish(null, 'agreed'); else toast(`${BOTS[G.bot].name} declines the draw.`);
}
const quit = () => G.mode === 'online' ? setEnd(last() < 2 ? 'abort' : 'resign') : finish(other(G.mode === 'bot' ? G.me : turn()), 'resign');
const resign = () => { const go = quit; D.set.confirm ? confirmBox('Resign?', 'The game counts as a loss.', 'Resign', go) : go(); };
const abort = () => { if (G.mode === 'online') return setEnd('abort'); preview(); store(); show('new'); toast('Game aborted.'); };

/* ---------- clock ---------- */
let warned = null;
const fmt = ms => { const s = ms / 1000; if (s < 20) return `0:${String(Math.floor(s)).padStart(2, '0')}.${Math.floor(s * 10 % 10)}`; const t = Math.ceil(s), h = t / 3600 | 0, m = (t % 3600) / 60 | 0, z = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${z}` : `${m}:${z}`; };
function clocks() {
  if (!G.tc) return;
  for (const c of 'wb') {
    const el = $(`.clock[data-c=${c}]`); if (!el) continue;
    const past = !atEnd() && view > 0 ? G.recs[view - 1].clk[ix(c)] : view === 0 && last() ? G.tc[0] * 1000 : null, t = past ?? timeLeft(c);
    el.textContent = fmt(t); el.classList.toggle('low', t < 20000); el.classList.toggle('on', !G.result && turn() === c);
  }
}
setInterval(() => {
  if (!running()) return; const c = turn(), t = timeLeft(c);
  if (t <= 0) { if (G.mode !== 'online') G.clk[ix(c)] = 0; return flagFall(c); }
  if (t < 10000 && warned !== G && (G.mode === 'local' || duel() && c === G.me)) { warned = G; sound('low'); }
  clocks();
}, 80);
addEventListener('pagehide', () => { saveHeard(); saveCur(); });
setInterval(() => { if (running() || net?.on) { saveHeard(); saveCur(); } }, 5000);

/* ---------- synthesized sounds ---------- */
let ac;
function sound(k) {
  if (!D.set.sound) return;
  try {
    ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const hit = (f, at = 0, len = .07, vol = .3, type = 'triangle') => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .55, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); };
    ({ move: () => hit(330), cap: () => { hit(260, 0, .09, .4); hit(620, .01, .04, .2, 'square'); }, castle: () => { hit(330); hit(300, .09); }, check: () => { hit(520, 0, .1); hit(780, .05, .12); }, start: () => { hit(392, 0, .14); hit(523, .12, .2); }, end: () => { hit(523, 0, .2); hit(392, .16, .2); hit(330, .32, .35); }, low: () => { hit(880, 0, .1); hit(880, .16, .1); }, pre: () => hit(220, 0, .04, .15) })[k]();
  } catch { }
}

/* ---------- board ---------- */
const board = $('#board'), sqs = {}; let pcs = [];
for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
  const n = 'abcdefgh'[f] + (r + 1), el = document.createElement('div'); el.className = 'sq' + ((f + r) % 2 ? ' l' : ''); sqs[n] = el; board.append(el);
}
const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); layer.setAttribute('viewBox', '0 0 8 8'); board.append(layer);
const xy = n => { const f = n.charCodeAt(0) - 97, r = +n[1] - 1; return flip ? [7 - f, r] : [f, 7 - r]; };
const at = (x, y) => { const b = board.getBoundingClientRect(), c = Math.floor((x - b.left) / b.width * 8), r = Math.floor((y - b.top) / b.height * 8); if (c < 0 || r < 0 || c > 7 || r > 7) return null; return flip ? 'abcdefgh'[7 - c] + (r + 1) : 'abcdefgh'[c] + (8 - r); };
function place(p, still) { const [x, y] = xy(p.sq); p.el.classList.toggle('still', !!still); p.el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
function position() { // with premoves previewed
  const o = shown.pieces();
  if (atEnd()) for (const p of premoves) { if (!o[p.from]) continue; o[p.to] = o[p.from]; delete o[p.from]; if (o[p.to][1] === 'P' && /[18]/.test(p.to)) o[p.to] = o[p.to][0] + 'Q'; if (o[p.to][1] === 'K' && Math.abs(p.from.charCodeAt(0) - p.to.charCodeAt(0)) === 2) { const k = p.to[0] === 'g', r = p.to[1]; if (o[(k ? 'h' : 'a') + r]) { o[(k ? 'f' : 'd') + r] = o[(k ? 'h' : 'a') + r]; delete o[(k ? 'h' : 'a') + r]; } } }
  return o;
}
let map = {}, wasFlip = false, noAnim = null;
function drawPieces() {
  map = position(); const need = { ...map }, pool = [], turned = wasFlip !== flip; wasFlip = flip;
  pcs = pcs.filter(p => { if (need[p.sq] === p.t) { delete need[p.sq]; place(p, turned || p.sq === noAnim); return true; } pool.push(p); return false; });
  for (const s in need) {
    const cand = pool.filter(p => p.t === need[s]); let p = cand[0];
    if (p) { pool.splice(pool.indexOf(p), 1); p.sq = s; place(p, turned || s === noAnim); }
    else { p = { el: document.createElement('div'), t: need[s], sq: s }; p.el.className = 'pc'; p.el.style.backgroundImage = PIECES[p.t]; place(p, true); board.append(p.el); }
    pcs.push(p);
  }
  pool.forEach(p => p.el.remove()); noAnim = null;
}
const mover = () => { // color the user may move right now, or null
  if (G.mode === 'free') return 'wb'[shown.side]; if (G.mode === 'watch') return null; if (G.mode === 'train') return T?.state === 'ask' && atEnd() ? G.me : null;
  if (G.result || !atEnd() || G.idle && D.setup.mode === 'online' || G.idle && G.mode === 'bot' && D.setup.color !== 'w') return null;
  if (G.mode === 'online' && !G.ready) return null;
  return duel() ? G.me : turn();
};
const isPre = () => duel() && !G.result && turn() !== G.me;
function preTargets(s) { // pure geometry: whatever is in the way now may change
  const p = map[s]; if (!p) return []; const f = s.charCodeAt(0) - 97, r = +s[1] - 1, out = [], add = (x, y) => { if (x >= 0 && y >= 0 && x < 8 && y < 8) { out.push('abcdefgh'[x] + (y + 1)); return true; } };
  const ray = (a, b) => { for (let i = 1; add(f + a * i, r + b * i); i++); };
  if (p[1] === 'P') { const d = p[0] === 'w' ? 1 : -1; add(f, r + d); if (r === (d > 0 ? 1 : 6)) add(f, r + 2 * d); add(f - 1, r + d); add(f + 1, r + d); }
  if (p[1] === 'N') for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(f + a, r + b);
  if ('BQ'.includes(p[1])) for (const a of [1, -1]) for (const b of [1, -1]) ray(a, b);
  if ('RQ'.includes(p[1])) for (const a of [1, -1]) { ray(a, 0); ray(0, a); }
  if (p[1] === 'K') { for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) add(f + a, r + b); const c = shown.castle >> (p[0] === 'w' ? 0 : 2); if (f === 4) { if (c & 1) add(6, r); if (c & 2) add(2, r); } }
  return out;
}
const targets = s => isPre() ? preTargets(s) : shown.legal().filter(m => E.name(E.from(m)) === s).map(m => E.name(E.to(m)));
function drawSquares() {
  const lm = view ? G.recs[view - 1].uci : '', tg = sel && D.set.legal ? new Set(targets(sel)) : new Set(), chk = shown.check() ? E.name(shown.k[shown.side]) : '', pre = new Set(atEnd() ? premoves.flatMap(p => [p.from, p.to]) : []);
  for (const n in sqs) {
    const el = sqs[n], [x, y] = xy(n), k = el.classList; el.style.left = x * 12.5 + '%'; el.style.top = y * 12.5 + '%';
    k.toggle('last', !!lm && (lm.startsWith(n) || lm.slice(2, 4) === n)); k.toggle('sel', sel === n); k.toggle('dot', tg.has(n)); k.toggle('cap', tg.has(n) && !!map[n]); k.toggle('chk', chk === n); k.toggle('pre', pre.has(n)); k.toggle('mark', marks.has(n)); k.remove('over');
    el.innerHTML = (x === 0 ? `<span class="r">${n[1]}</span>` : '') + (y === 7 ? `<span class="f">${n[0]}</span>` : '');
  }
}
function drawArrows() {
  const list = arrows.map(a => [a, '#f08a24']); const best = bestArrow(); if (best) list.push([best, '#2f9e6b']); if (hintArrow && atEnd()) list.push([hintArrow, '#2f9e6b']);
  layer.innerHTML = list.map(([a, c]) => {
    const [x1, y1] = xy(a), [x2, y2] = xy(a.slice(2)), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy), t = Math.atan2(dy, dx) * 180 / Math.PI;
    return `<path transform="translate(${x1 + .5} ${y1 + .5}) rotate(${t})" d="M.3-.1H${L - .42}V-.28L${L - .02} 0L${L - .42} .28V.1H.3z" fill="${c}" opacity=".85"/>`;
  }).join('');
  board.querySelector('.badge')?.remove();
  const mk = G.review?.marks?.[view - 1];
  if (mk && tab === 'review') { const [x, y] = xy(G.recs[view - 1].uci.slice(2)), b = document.createElement('div'); b.className = 'badge'; b.style.cssText = `left:${Math.min(x + 1, 7.85) * 12.5}%;top:${Math.max(y, .2) * 12.5}%;background:${KIND[mk][2]}`; b.textContent = KIND[mk][1]; board.append(b); }
}
function bestArrow() {
  if (tab !== 'review') return null;
  if (G.mode === 'free') return live?.fen === fenAt(view) ? live.lines[0]?.move : null;
  const v = G.review; return v?.marks && view && !['best', 'brilliant', 'book', 'forced'].includes(v.marks[view - 1]) ? v.evals[view - 1].best : null;
}

/* ---------- board input ---------- */
let drag = null, rstart = null;
function tryMove(a, b) {
  if (a === b) return false;
  if (isPre()) { if (!D.set.premove || !preTargets(a).includes(b)) return false; premoves.push({ from: a, to: b }); sel = null; noAnim = drag?.moved ? b : null; sound('pre'); render(); return true; }
  // castling also works by dropping the king on the rook
  if (map[a]?.[1] === 'K' && map[b] === map[a][0] + 'R') { const t = (b[0] > a[0] ? 'g' : 'c') + a[1]; if (shown.find(a + t)) b = t; }
  const ms = shown.legal().filter(m => shown.uci(m).startsWith(a + b)); if (!ms.length) return false;
  noAnim = drag?.moved ? b : null;
  if (E.promo(ms[0])) { if (D.set.queen) return commit(a + b + 'q'); promote(a, b); return true; }
  return commit(a + b);
}
function promote(a, b) {
  const c = map[a][0], [x, y] = xy(b), up = y === 7, veil = document.createElement('div'), box = document.createElement('div'), n = last(), g = G;
  veil.className = 'veil'; box.className = 'promo' + (up ? ' up' : ''); box.style.cssText = `left:${x * 12.5}%;${up ? 'bottom' : 'top'}:0`;
  box.innerHTML = [['q', 'Queen'], ['n', 'Knight'], ['r', 'Rook'], ['b', 'Bishop']].map(([t, l]) => `<button data-t="${t}" aria-label="${l}" style='background-image:${PIECES[c + t.toUpperCase()]}'></button>`).join('');
  const done = () => { veil.remove(); box.remove(); }; veil.className += ' promoveil';
  veil.onpointerdown = e => { e.stopPropagation(); done(); render(); };
  box.onpointerdown = e => e.stopPropagation();
  box.onclick = e => { const t = e.target.dataset.t; if (!t) return; done(); if (g === G && (last() === n || G.mode === 'free')) commit(a + b + t); };
  board.append(veil, box); box.firstChild.focus();
}
board.addEventListener('contextmenu', e => e.preventDefault());
board.addEventListener('pointerdown', e => {
  const s = at(e.clientX, e.clientY); if (!s) return;
  if (e.button === 2) { if (premoves.length || drag) { premoves = []; endDrag(); sel = null; render(); return; } rstart = s; return; }
  if (e.button) return; e.preventDefault();
  if (marks.size || arrows.length) { marks.clear(); arrows = []; }
  const mine = mover(), own = mine && map[s]?.[0] === mine;
  if (sel && sel !== s && tryMove(sel, s)) return;
  if (own && !(isPre() && !D.set.premove)) {
    const p = pcs.find(p => p.sq === s); drag = { p, s, was: sel === s, x: e.clientX, y: e.clientY, moved: false }; sel = s; board.setPointerCapture(e.pointerId);
  } else sel = null;
  drawSquares(); drawArrows();
});
board.addEventListener('pointermove', e => {
  if (!drag) return; if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
  drag.moved = true; const b = board.getBoundingClientRect(), z = b.width / 8; drag.p.el.classList.add('drag');
  drag.p.el.style.transform = `translate(${e.clientX - b.left - z / 2}px,${e.clientY - b.top - z / 2}px)`;
  const o = at(e.clientX, e.clientY); $$('.sq.over').forEach(x => x.classList.remove('over')); if (o) sqs[o].classList.add('over');
});
function endDrag() { if (drag) { drag.p.el.classList.remove('drag'); place(drag.p, true); drag = null; } }
board.addEventListener('pointerup', e => {
  const s = at(e.clientX, e.clientY);
  if (e.button === 2) {
    if (!rstart || !s) return; if (rstart === s) marks.has(s) ? marks.delete(s) : marks.add(s); else { const a = rstart + s, i = arrows.indexOf(a); i < 0 ? arrows.push(a) : arrows.splice(i, 1); }
    rstart = null; drawSquares(); drawArrows(); return;
  }
  if (!drag) return; const d = drag; d.p.el.classList.remove('drag');
  if (d.moved) { if (!(s && tryMove(d.s, s))) { sel = null; place(d.p, true); drawSquares(); } }
  else if (d.was) { sel = null; drawSquares(); }
  drag = null;
});
board.addEventListener('pointercancel', () => { endDrag(); sel = null; drawSquares(); });

/* ---------- players and panel ---------- */
const CNT = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, PV = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
function player(el, c) {
  const have = { w: {}, b: {} }; for (const p of Object.values(shown.pieces())) have[p[0]][p[1]] = (have[p[0]][p[1]] || 0) + 1;
  const o = other(c), sum = k => Object.keys(PV).reduce((a, t) => a + PV[t] * (have[k][t] || 0), 0), diff = sum(c) - sum(o);
  const caps = 'PNBRQ'.split('').map(t => { const n = Math.max(0, CNT[t] - (have[o][t] || 0)); return Array.from({ length: n }, (_, i) => `<i class="${i === n - 1 ? 'gap' : ''}" style='background-image:${PIECES[o + t]}'></i>`).join(''); }).join('');
  const bot = G.mode === 'bot' && c !== G.me ? BOTS[G.bot] : null, side = c === 'w' ? 'White' : 'Black';
  const name = bot ? `${bot.name} <span>${bot.elo}</span>` : G.mode === 'online' ? c === G.me ? 'You' : RIVAL : G.mode === 'watch' ? side : G.mode === 'train' ? c === G.me ? 'You' : T ? esc(oppName(T.x)) : side : G.mode === 'pgn' ? esc(G.names[ix(c)]) + (G.elos[ix(c)] ? ` <span>${G.elos[ix(c)]}</span>` : '') : G.mode === 'bot' ? `You${G.tc ? ` <span>${D.elo[cat(G.tc)]}</span>` : ''}` : side;
  el.innerHTML = `<div class="ava" style='background-color:${bot ? bot.hue : c === 'w' ? '#8fb3ba' : '#dfe7e6'};background-image:${PIECES[c + (bot ? 'PPNBRQK'[G.bot] : 'K')]}'></div><div class="who"><b>${name}${awayFor(c) ? ' <span class="away">disconnected</span>' : ''}</b><div class="caps">${caps}${diff > 0 ? `<em>+${diff}</em>` : ''}</div></div>${G.tc && G.mode !== 'free' ? `<div class="clock" data-c="${c}"></div>` : ''}`;
}
function openingName() {
  if (G.start !== E.START) return ''; const s = G.recs.slice(0, view).map(r => r.san); let b = null;
  for (const o of OPENINGS) if (o.moves.length <= s.length && o.moves.every((m, i) => m === s[i]) && (!b || o.moves.length > b.moves.length)) b = o;
  return b ? b.name : '';
}
function movesHtml(rev) {
  const off = G.start.split(' ')[1] === 'b' ? 1 : 0, n0 = +G.start.split(' ')[5] || 1; let h = '';
  const cell = i => {
    const r = G.recs[i]; if (!r) return '<b></b>'; const k = rev && G.review?.marks?.[i];
    const used = G.tc && !rev ? ((i > 1 ? G.recs[i - 2].clk[(i + off) % 2] : G.tc[0] * 1000) + (i ? G.tc[1] * 1000 : 0) - r.clk[(i + off) % 2]) / 1000 : 0;
    return `<button data-ply="${i + 1}" class="${view === i + 1 ? 'cur' : ''}">${k ? `<i class="tag" style="background:${KIND[k][2]};font-style:normal">${KIND[k][1]}</i>` : ''}${fig(r.san)}${used > .05 ? `<small>${used.toFixed(1)}</small>` : ''}</button>`;
  };
  for (let i = -off, n = n0; i < last(); i += 2, n++) h += `<li><span>${n}.</span>${i < 0 ? '<b>…</b>' : cell(i)}${cell(i + 1)}</li>`;
  if (G.result) h += `<li class="empty">${resultText().join(' ')}</li>`;
  return h || '<li class="empty">No moves yet.</li>';
}
const ICON = { first: 'M7 5v14M18 5l-7 7 7 7', prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', end: 'M17 5v14M6 5l7 7-7 7', flip: 'M8 4v15m0 0-4-4m4 4 4-4M16 20V5m0 0-4 4m4-4 4 4' };
$$('.navbtns').forEach(n => n.innerHTML = [['first', 'Start'], ['prev', 'Previous move'], ['next', 'Next move'], ['end', 'Last move'], ['flip', 'Flip board']].map(([k, l]) => `<button data-nav="${k}" aria-label="${l}" title="${l}"><svg viewBox="0 0 24 24"><path d="${ICON[k]}"/></svg></button>`).join(''));
const audience = () => { const n = watchers(); return n ? ` ${n} watching.` : ''; };
const drawPlayers = () => { player($('#p-top'), flip ? 'w' : 'b'); player($('#p-bot'), flip ? 'b' : 'w'); clocks(); };
function statusText() {
  if (G.mode === 'watch') return G.result ? '' : 'You are watching. ' + (net && !net.up ? 'Reconnecting…' : `${turn() === 'w' ? 'White' : 'Black'} to move.`) + audience();
  if (G.mode === 'train') return 'Practice: see the Train tab.';
  if (G.idle) return 'Pick an opponent and a time control in the Play tab, or just make a move.';
  if (G.result) return ''; if (G.mode === 'free') return '';
  if (!atEnd()) return 'You are viewing an earlier move.';
  if (premoves.length) return premoves.length === 1 ? 'Premove queued.' : `${premoves.length} premoves queued.`;
  if (G.mode === 'online' && !G.ready) return 'Connecting to the game…';
  if (G.mode === 'online' && net && !net.up) return 'You are offline. Reconnecting…';
  if (canClaim()) return 'Your opponent has been gone for a while. You can wait or claim the win.';
  if (offered()) return 'Your opponent offers a draw. Moving declines it.';
  const ck = G.pos.check() ? ' Check!' : '';
  return (G.mode === 'online' ? turn() === G.me ? 'Your move.' : 'Opponent to move.' : G.mode === 'bot' ? turn() === G.me ? 'Your move.' : `${BOTS[G.bot].name} is thinking…` : `${turn() === 'w' ? 'White' : 'Black'} to move.`) + ck + audience();
}
const btn = (id, label, cls = '', dis) => `<button data-act="${id}" class="${cls}" ${dis ? 'disabled' : ''}>${label}</button>`;
function drawActs() {
  const mine = !duel() || turn() === G.me;
  $('#acts').innerHTML = G.mode === 'watch' ? (G.result ? btn('review', 'Review', 'main') + btn('pgn', 'Copy PGN') : '') + btn('unwatch', 'Stop watching') : G.mode === 'train' ? btn('traintab', 'Back to practice', 'main') + btn('trainstop', 'Stop') : G.mode === 'free' ? btn('new', 'New game', 'main') + btn('review', 'View analysis') : G.mode === 'pgn' ? btn('review', 'Review', 'main') + btn('new', 'New game') + btn('pgn', 'Copy PGN') : G.result
    ? btn('rematch', G.mode === 'online' && rematchAsked() ? 'Accept rematch' : 'Rematch', 'main') + btn('review', 'Review') + btn('pgn', 'Copy PGN')
    : (last() < 2 && !G.idle ? btn('abort', 'Abort game') : G.idle ? '' : btn('resign', 'Resign')) + (canClaim() ? btn('claim', 'Claim the win', 'main') : '') + btn('draw', offered() ? 'Accept draw' : 'Offer draw', offered() ? 'main' : '', G.mode === 'online' ? last() < 2 : !mine || last() < 2) + (G.rated ? '' : btn('undo', 'Take back', '', last() < (G.mode === 'bot' && mine ? 2 : 1)) + btn('hint', 'Hint', '', !mine));
}
function render() {
  shown = new E.Game(fenAt(view)); drawPieces(); drawSquares(); drawArrows();
  board.querySelectorAll('.promo,.promoveil').forEach(x => x.remove());
  drawPlayers();
  $('#opening').textContent = openingName() || (G.start !== E.START ? 'Custom position' : 'Starting position');
  const rev = tab === 'review';
  for (const [p, r] of [['game', 0], ['review', 1]]) {
    const ol = $(`[data-pane=${p}] .moves`); ol.innerHTML = movesHtml(r); const c = ol.querySelector('.cur');
    if (c) { const t = c.offsetTop; if (t < ol.scrollTop || t + 36 > ol.scrollTop + ol.clientHeight) ol.scrollTop = t - ol.clientHeight / 2; } else ol.scrollTop = 0;
  }
  $('#status').textContent = statusText();
  drawActs();
  $('#typed').hidden = !(playing() || G.mode === 'free');
  $('#ratings').innerHTML = Object.keys(CATN).map(k => `${CATN[k]} <b>${D.elo[k]}</b>`).join(' &nbsp; ');
  drawReview(); drawEval(rev); if (tab === 'train') drawTrain();
}
function go(n) { n = Math.max(0, Math.min(last(), n)); if (n === view) return; view = n; sel = null; hintArrow = null; marks.clear(); arrows = []; render(); if (G.mode === 'free') analyse(); }
function show(t) {
  tab = t; $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t)); $$('.pane').forEach(p => p.hidden = p.dataset.pane !== t);
  if (t === 'history') drawHist(); if (t === 'new') drawSetup(); render(); if (t === 'review' && G.mode === 'free') analyse();
}

/* ---------- new game ---------- */
function drawSetup() {
  const s = D.setup, bot = s.mode === 'bot';
  drawLobby();
  $$('#mode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === s.mode)); $$('#color button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === s.color));
  $('#bots').hidden = $('#ratedbox').hidden = !bot; $('#colorbox').hidden = s.mode === 'local';
  $('#bots').innerHTML = BOTS.map((b, i) => `<button role="radio" data-i="${i}" aria-checked="${i === s.bot}"><div class="ava" style='background-color:${b.hue};background-image:${PIECES['b' + 'PPNBRQK'[i]]}'></div><span><b>${b.name} · ${b.elo}</b><small>${b.text}</small></span></button>`).join('');
  $('#times').innerHTML = [...TIMES, ['No clock']].map((t, i) => `<button data-i="${i}" aria-pressed="${i === s.time}">${t[0]}</button>`).join('');
  $('#rated').checked = s.rated && s.time < TIMES.length; $('#rated').disabled = s.time >= TIMES.length;
}
const setup = (k, v) => { D.setup[k] = v; store(); drawSetup(); if (G.idle) preview(); };
$('#mode').onclick = e => e.target.dataset.v && setup('mode', e.target.dataset.v);
$('#color').onclick = e => e.target.dataset.v && setup('color', e.target.dataset.v);
$('#bots').onclick = e => { const b = e.target.closest('button'); if (b) setup('bot', +b.dataset.i); };
$('#times').onclick = e => { const b = e.target.closest('button'); if (b) setup('time', +b.dataset.i); };
$('#rated').onchange = e => setup('rated', e.target.checked);
$('#start').onclick = () => { if (G.mode === 'watch') preview(); return D.setup.mode === 'online' ? busy() ? toast('Finish your current game first.') : invite() : playing() && !G.idle && (last() > 1 || G.mode === 'online') ? confirmBox('Leave the current game?', 'You will resign the current game.', 'New game', () => { quit(); newGame(); }) : newGame(); };
// board ready: White's first move starts the game with the current choices
function preview() {
  const s = { ...D.setup, ...(D.setup.mode === 'online' && { mode: 'local' }) }, tc = TIMES[s.time];
  create({ mode: s.mode, bot: s.bot, me: s.color === 'b' ? 'b' : 'w', tc: tc ? [tc[1], tc[2]] : null, rated: !!(s.mode === 'bot' && s.rated && tc) });
  G.idle = true; D.cur = null; render();
}

/* ---------- analysis ---------- */
const KIND = { brilliant: ['Brilliant', '!!', '#12a594'], best: ['Best', '★', '#2f9e6b'], excellent: ['Excellent', '✓', '#5a9e3a'], good: ['Good', '•', '#7d9a5f'], book: ['Book', '≡', '#a1794f'], forced: ['Forced', '→', '#7b8a90'], inaccuracy: ['Inaccuracy', '?!', '#d39a12'], mistake: ['Mistake', '?', '#e07b1f'], blunder: ['Blunder', '??', '#d3342b'] };
const win = e => 1 / (1 + Math.exp(-.00368208 * Math.max(-1500, Math.min(1500, e.cp))));   // White's winning probability
const score = e => e.end ? (e.cp ? '#' : '½') : e.mate ? `${e.mate > 0 ? '+' : '−'}M${Math.abs(e.mate)}` : (e.cp < 0 ? '−' : '+') + (Math.abs(e.cp) / 100).toFixed(1);
// evaluates every position of a game and rates its moves; null if alive() turned false on the way
async function reviewGame(start, moves, step, alive) {
  const n = moves.length, ev = [], sans = [], ms = Math.max(70, Math.min(220, 14000 / (n + 1))), g = new E.Game(start);
  for (const u of moves) { const m = g.find(u); sans.push(g.san(m)); g.play(m); }
  for (let i = 0; i <= n; i++) { ev.push(await ask({ type: 'eval', start, moves: moves.slice(0, i), ms })); if (!alive()) return null; step((i + 1) / (n + 1)); }
  let book = 0; if (start === E.START) for (const o of OPENINGS) { let k = 0; while (k < o.moves.length && sans[k] === o.moves[k]) k++; book = Math.max(book, k); }
  const acc = [[], []], pos = new E.Game(start);
  const mk = moves.map((u, i) => {
    const w = pos.side === 0, a = w ? win(ev[i]) : 1 - win(ev[i]), b = w ? win(ev[i + 1]) : 1 - win(ev[i + 1]), loss = ev[i].best === u ? 0 : Math.max(0, a - b);
    const m = pos.find(u), got = E.VAL[E.cap(m) & 7], pawn = (pos.b[E.from(m)] & 7) === 1; pos.play(m);
    acc[w ? 0 : 1].push(Math.max(0, Math.min(100, 103.1668 * Math.exp(-4.354 * loss) - 3.1669)));
    if (i < book) return 'book'; if (ev[i].only) return 'forced';
    if (loss < .02 && !pawn && !E.promo(m) && a < .95 && b > .5 && pos.see(E.to(m)) - got >= 150) return 'brilliant'; // sound sacrifice
    return loss === 0 ? 'best' : loss < .02 ? 'excellent' : loss < .05 ? 'good' : loss < .1 ? 'inaccuracy' : loss < .2 ? 'mistake' : 'blunder';
  });
  const mean = v => v.length ? (v.reduce((x, y) => x + y) / v.length + v.length / v.reduce((x, y) => x + 1 / Math.max(5, y), 0)) / 2 : null;
  return { evals: ev, marks: mk, acc: acc.map(mean) };
}
function saveReview(id, r) { saved.pull(); const x = D.hist.find(x => F.idOf(x) === id); if (x) { x.review = F.pack(r); store(); } }
async function review() {
  const g = G; cancel(); g.review = { p: 0 }; show('review');
  const r = await reviewGame(g.start, ucis(), p => { g.review.p = p; const b = $('#rev progress'); if (b) b.value = p; }, () => g === G); if (!r) return;
  g.review = r; saveReview(F.idOf(g), r); if (view === last() && last()) view = 1; render();
}
let revTok = 0;
async function analyse() {
  if (tab !== 'review' || G.mode !== 'free') return;
  const g = G, fen = fenAt(view), tok = ++revTok; cancel();
  if (shown.status()) { live = { fen, lines: [], end: shown.status() }; return render(); }
  live = { fen, lines: [] }; render();
  await ask({ type: 'lines', start: G.start, moves: ucis(view), ms: [80, 300, 900] }, r => { if (g === G && tok === revTok) { live = { fen, lines: r.lines }; drawReview(); drawEval(true); drawArrows(); } });
}
function curEval() {
  if (G.mode === 'free') return live?.fen === fenAt(view) ? live.end ? { cp: live.end.type === 'mate' ? (live.end.winner ? -10000 : 10000) : 0, end: 1 } : live.lines[0] : null;
  return G.review?.evals?.[view];
}
function drawEval(on) { const e = curEval(), el = $('#evalbar'); el.hidden = !(on && (G.mode === 'free' || G.review?.evals)); el.classList.toggle('flip', flip); if (e) { el.firstChild.style.height = (Math.abs(e.cp) >= 10000 ? (e.cp > 0 ? 100 : 0) : win(e) * 100) + '%'; el.title = score(e); } }
// imported games: whose mistakes are the user's
const sideBox = () => G.mode === 'pgn' ? `<p>Which side did you play?</p><div class="seg" id="side">${[['w', 'White'], ['b', 'Black'], ['', 'Neither']].map(([v, l]) => `<button data-side="${v}" aria-pressed="${(G.side || '') === v}">${l}</button>`).join('')}</div>` : '';
function setSide(v) { saved.pull(); const x = D.hist.find(x => F.idOf(x) === F.idOf(G)); G.side = v || null; if (x) { x.side = G.side; store(); } render(); }
function drawReview() {
  const el = $('#rev'), v = G.review; let acts = '';
  if (G.mode === 'free') {
    el.innerHTML = '<p><b>Free board.</b> Move either side: the engine shows its three best lines.</p>' + (live?.end ? `<p>${live.end.type === 'mate' ? 'Checkmate.' : 'Draw ' + WHY[live.end.type] + '.'}</p>` : [0, 1, 2].map(i => { const l = live?.lines[i]; return `<div class="line">${l ? `<b>${score(l)}</b><span>${fig(l.pv.join(' '))}</span>` : ''}</div>`; }).join('')) + (live?.lines[0] ? `<p><small>Depth ${live.lines[0].depth}</small></p>` : '');
    acts = btn('reset', 'Reset') + btn('fen', 'Copy FEN') + btn('pgn', 'Copy PGN');
  } else if (G.mode === 'train') el.innerHTML = '<p>Analysis is off while you practice.</p>';
  else if (!G.result) {
    el.innerHTML = '<p>Analysis opens once the game is over. To try out lines, use the free board.</p>'; if (G.idle || last() < 2 && G.mode !== 'online') acts = btn('free', 'Open free board', 'main');
  } else if (!v) { el.innerHTML = sideBox() + '<p>The engine reviews every move, works out accuracy and flags the turning points.</p>'; acts = btn('doreview', 'Review the game', 'main', !last()) + btn('free', 'Open on free board'); }
  else if (!v.marks) el.innerHTML = `<p>Analyzing…</p><progress max="1" value="${v.p}"></progress>`;
  else {
    const count = (k, s) => v.marks.filter((m, i) => m === k && (G.start.split(' ')[1] === 'w') === (i % 2 === s)).length;
    const k = v.marks[view - 1], e = v.evals[view], b = view && v.evals[view - 1];
    el.innerHTML = `${sideBox()}<div class="acc">${['White', 'Black'].map((n, i) => `<div>${n}<b>${v.acc[i] == null ? '–' : v.acc[i].toFixed(1)}</b>accuracy</div>`).join('')}</div><svg id="graph" viewBox="0 0 1000 100" preserveAspectRatio="none"></svg>
    <div class="verdict">${k ? `<b>${fig(G.recs[view - 1].san)}: ${KIND[k][0].toLowerCase()}</b> (${score(e)})${bestArrow() ? `<br>The best move was ${fig(b.san)}.` : ''}` : 'Starting position. Step through the moves to see how each one was rated.'}</div>
    <h2>Move ratings</h2><div class="marks"><span></span><b>W</b><b>B</b>${Object.entries(KIND).map(([id, [n, t, c]]) => `<span><i class="tag" style="background:${c};font-style:normal">${t}</i>${n}</span><b>${count(id, 0)}</b><b>${count(id, 1)}</b>`).join('')}</div>`;
    const N = v.evals.length - 1 || 1, pts = v.evals.map((x, i) => `${i / N * 1000},${100 - (Math.abs(x.cp) >= 10000 ? +(x.cp > 0) : win(x)) * 100}`);
    $('#graph').innerHTML = `<path d="M0,100L${pts.join('L')}L1000,100z" fill="#f4f6f5"/><path d="M0 50H1000" stroke="#8a9599" vector-effect="non-scaling-stroke"/><path d="M${view / N * 1000} 0V100" stroke="#e5482f" stroke-width="3" vector-effect="non-scaling-stroke"/>`;
    $('#graph').onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); go(Math.round((ev.clientX - r.left) / r.width * N)); };
    const x = D.hist.find(x => F.idOf(x) === F.idOf(G)), bad = x ? Trainer.mistakes(x, F.idOf).filter(p => !D.train[p.id]?.out).length : 0;
    acts = (bad ? btn('traingameonly', bad === 1 ? 'Practice your mistake' : `Practice your ${bad} mistakes`, 'main') : '') + btn('free', 'Try lines from here') + btn('pgn', 'Copy PGN');
  }
  $('#revacts').innerHTML = acts;
}

/* ---------- practice on your own mistakes ---------- */
// T: the position being asked. state: prep (checking it), ask, check (judging the answer), done
let T = null, batch = null, tally = [0, 0], only = null, asked = new Set();
const oppName = x => x.mode === 'bot' ? BOTS[x.bot].name : x.mode === 'online' ? RIVAL : x.names[x.side === 'w' ? 1 : 0];
const todo = () => { const p = Trainer.plan(D.hist, D.train, F.idOf, Date.now()); if (only) p.now = D.hist.filter(x => F.idOf(x) === only).flatMap(x => Trainer.mistakes(x, F.idOf)).filter(q => !asked.has(q.id) && !D.train[q.id]?.out); return p; };
const unreviewed = () => D.hist.filter(x => !x.review && x.moves.length > 5 && Trainer.sideOf(x));
const winOf = (me, e) => me === 'w' ? win(e) : 1 - win(e);
function remember(id, t) { saved.pull(); D.train = Trainer.prune({ ...D.train, [id]: t }, D.hist, F.idOf); store(); }

function startTrain(gameId = null) {
  if (busy()) return toast('Finish your current game first.');
  only = gameId; asked = new Set(); tally = [0, 0]; nextTrain();
}
async function nextTrain() {
  let cleared = 0;
  for (;;) {
    const p = todo().now[0]; if (!p) return endTrain(tally[1] ? `Done: ${tally[0]} of ${tally[1]} solved at the first try.` : cleared ? 'A closer look showed no real mistakes here.' : '');
    // the board shows the opponent's last move, then it is the user's turn
    const us = p.x.moves.map(m => m.uci || m), pos = new E.Game(p.x.start), me = Trainer.sideOf(p.x), from = Math.max(0, p.i - 1); us.slice(0, from).forEach(u => pos.play(pos.find(u)));
    create({ mode: 'train', me, start: pos.fen(), moves: us.slice(from, p.i), rated: true }); flip = me === 'b'; asked.add(p.id);
    const t = T = { ...p, me, played: us[p.i], state: 'prep', tries: 0, note: '' }; t.playedSan = G.pos.san(G.pos.find(t.played)); show('train');
    // the review was quick: look deeper before saying that a move was wrong
    const q = { type: 'eval', start: G.start }, before = await ask({ ...q, moves: ucis(), ms: 900 }); if (T !== t) return;
    const after = await ask({ ...q, moves: [...ucis(), t.played], ms: 600 }); if (T !== t) return;
    t.win = winOf(me, before); t.best = before.best; t.bestSan = before.san;
    if (t.best === t.played || !D.train[t.id] && t.win - winOf(me, after) < .08) { remember(t.id, { out: 1, at: Date.now() }); cleared++; continue; } // checked only the first time: evaluations vary a little
    t.state = 'ask'; return render();
  }
}
function endTrain(msg) { T = null; only = null; preview(); show('train'); if (msg) toast(msg); }
function attempt(u) {
  const t = T, m = t?.state === 'ask' && G.pos.find(u); if (!m) return false;
  const san = G.pos.san(m); record(m); view = last(); sel = null; hintArrow = null; marks.clear(); arrows = []; moveSound(m, G.pos.status()); t.state = 'check'; render(); judge(t, u, san);
  return true;
}
async function judge(t, u, san) {
  let ok = u === t.best;
  if (!ok && u !== t.played) { const e = await ask({ type: 'eval', start: G.start, moves: ucis(), ms: 700 }); if (T !== t) return; ok = t.win - winOf(t.me, e) < .05; } // other good moves count too
  if (ok) { settle(t, !t.tries); t.state = 'done'; t.note = u === t.best ? `${fig(san)} is the best move.` : `${fig(san)} works too. The engine prefers ${fig(t.bestSan)}.`; return render(); }
  settle(t, false); t.tries++;
  await new Promise(r => setTimeout(r, 450)); if (T !== t) return;
  G.pos.undo(); G.recs.pop(); view = last(); t.state = 'ask'; t.note = u === t.played ? `${fig(san)} is what you played in the game. Look for something better.` : `${fig(san)} is not it. Try again.`; render();
}
function settle(t, first) { if (t.graded) return; t.graded = true; tally[1]++; if (first) tally[0]++; remember(t.id, Trainer.grade(D.train[t.id], first, Date.now())); }
function solution() { const t = T; if (t?.state !== 'ask') return; settle(t, false); t.state = 'done'; view = last(); hintArrow = t.best; t.note = `The best move was ${fig(t.bestSan)}.`; render(); }
function trainStatus() { return !T ? '' : T.state === 'prep' ? 'Preparing the position…' : T.state === 'check' ? 'Checking your move…' : T.note || `${T.me === 'w' ? 'White' : 'Black'} to move: find a better one.`; }

// reviews the games that have not been reviewed yet, one after the other, while nothing else needs the engine
async function reviewAll() {
  if (busy()) return toast('Finish your current game first.');
  const list = unreviewed(); cancel(); const b = batch = { n: 0, of: list.length, p: 0 }; drawTrain();
  for (const x of list) {
    const r = await reviewGame(x.start, x.moves.map(m => m.uci || m), p => { b.p = p; const e = $('#train progress'); if (e) e.value = (b.n + p) / b.of; }, () => batch === b); if (!r) return;
    saveReview(F.idOf(x), r); b.n++; if (tab === 'train') drawTrain();
  }
  batch = null; if (tab === 'train') drawTrain();
}
function drawTrain() {
  const el = $('#train'), t = G.mode === 'train' ? T : null; if (!t) only = null; // practice on a single game ends when it is left
  const p = todo(), s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; $('#trainform').hidden = t?.state !== 'ask';
  if (t) {
    const n = Math.ceil((t.i + 1 + (t.x.start.split(' ')[1] === 'b')) / 2) + (+t.x.start.split(' ')[5] || 1) - 1;
    el.innerHTML = `<p><small>Against ${esc(oppName(t.x))}, ${day(t.x)}, move ${n}</small></p><p>You played <b>${fig(t.playedSan)}</b>${t.state === 'prep' ? '' : t.bad ? ', a blunder' : ', a mistake'}. Find a better move.</p><div class="verdict" role="status">${trainStatus()}</div>${tally[1] ? `<p><small>${tally[0]} of ${tally[1]} solved at the first try.</small></p>` : ''}`;
    $('#trainacts').innerHTML = (t.state === 'done' ? btn('trainnext', 'Next', 'main') + btn('traingame', 'Open the game') : btn('solution', 'Show the solution', '', t.state !== 'ask')) + btn('trainstop', 'Stop');
    return;
  }
  const u = unreviewed().length, ask = D.hist.filter(x => x.mode === 'pgn' && x.review && !x.side).length;
  el.innerHTML = `<p>Go back to the positions where you went wrong and find a better move. The ones you solve come back after longer and longer breaks.</p>
    <div class="acc"><div>To practice<b>${p.now.length}</b>now</div><div>Learned<b>${p.done}</b>${p.later ? s(p.later, 'position') + ' later' : 'so far'}</div></div>
    ${batch ? `<p>Reviewing game ${Math.min(batch.n + 1, batch.of)} of ${batch.of}…</p><progress max="1" value="${(batch.n + batch.p) / batch.of}"></progress>` : u ? `<p>${u === 1 ? '1 of your games has' : u + ' of your games have'} not been reviewed yet: mistakes are found there.</p>` : !p.now.length && !p.later && !p.done ? '<p>There is nothing to practice yet. Play against the computer or a friend, or import your games as PGN in the Analysis tab.</p>' : ''}
    ${ask ? `<p>${s(ask, 'imported game')} left out: open ${ask === 1 ? 'it' : 'them'} from the Archive and say which side you played.</p>` : ''}`;
  $('#trainacts').innerHTML = btn('train', 'Start', p.now.length ? 'main' : '', !p.now.length) + (batch ? btn('batchstop', 'Stop the review') : u ? btn('batch', u === 1 ? 'Review it' : `Review ${u} games`, p.now.length ? '' : 'main') : '');
}

/* ---------- PGN and FEN ---------- */
function pgn() {
  const d = new Date(G.when), date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('.');
  const nm = c => G.mode === 'pgn' ? G.names[ix(c)].replace(/["\\]/g, '') : duel() ? c === G.me ? 'You' : (G.mode === 'bot' ? BOTS[G.bot].name : RIVAL).replace(/["\\]/g, '') : c === 'w' ? 'White' : 'Black', res = !G.result || G.result.why === 'open' ? '*' : !G.result.winner ? '1/2-1/2' : G.result.winner === 'w' ? '1-0' : '0-1';
  const h = { Event: 'Open Chess', Site: '?', Date: G.mode === 'pgn' ? G.date || '????.??.??' : date, Round: '-', White: nm('w'), Black: nm('b'), Result: res }; if (G.elos) ['WhiteElo', 'BlackElo'].forEach((k, i) => { if (G.elos[i]) h[k] = G.elos[i]; }); if (G.tc) h.TimeControl = G.tc[0] + (G.tc[1] ? '+' + G.tc[1] : ''); if (G.start !== E.START) { h.SetUp = '1'; h.FEN = G.start; }
  const off = G.start.split(' ')[1] === 'b' ? 1 : 0, n0 = +G.start.split(' ')[5];
  const clk = ms => { const s = ms / 1000; return `${s / 3600 | 0}:${String((s % 3600) / 60 | 0).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
  const mv = G.recs.map((r, i) => { const k = i + off, w = k % 2 === 0; return (w || !i || G.tc ? `${n0 + (k >> 1)}${w ? '.' : '...'} ` : '') + r.san + (G.tc ? ` {[%clk ${clk(r.clk[k % 2])}]}` : ''); }).join(' ');
  return Object.entries(h).map(([k, v]) => `[${k} "${v}"]`).join('\n') + `\n\n${mv} ${res}\n`;
}
async function copy(t, what) { try { await navigator.clipboard.writeText(t); toast(`${what} copied to the clipboard.`); } catch { $('#loadin').value = t; show('review'); toast('Copying is blocked: the text is in the box below.'); } }

/* ---------- archive ---------- */
const day = x => { const d = x.date ? new Date(x.date.replace(/\./g, '-') + 'T12:00') : new Date(x.when); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) }); };
const openGame = x => { create({ ...x, moves: [...x.moves], review: x.review ? F.unpack(x.review, x.moves.length) : null }); if (x.moves.length) G.clk = [...G.recs.at(-1).clk]; show('review'); };
function importGame(o) {
  saved.pull(); const same = D.hist.find(x => x.mode === 'pgn' && x.start === o.start && x.moves.join() === o.moves.join() && x.names.join() === o.names.join());
  const x = same || { ...o, side: Trainer.guessSide(D.hist, o.names), bot: null, me: 'w', tc: null, rated: false, when: Date.now() }; if (!same) { D.hist.unshift(x); D.hist.length = Math.min(F.MAX, D.hist.length); store(); }
  openGame(x);
}
function saveBackup() {
  const a = document.createElement('a'), d = new Date(), url = URL.createObjectURL(new Blob([F.backup(D.hist, D.elo, D.train)], { type: 'application/json' }));
  a.href = url; a.download = `openchess-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
$('#backupfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    if (f.size > 2e7) throw new Error('This file is too large to be a backup.');
    const txt = await f.text(); saved.pull(); const r = F.restore(txt, D.hist, D.elo); D.hist = r.hist; D.elo = r.elo; D.train = Trainer.prune(Trainer.merge(D.train, r.train), D.hist, F.idOf); store(); drawHist(); render();
    toast(`${r.added === 1 ? '1 game' : r.added + ' games'} added.${r.rated ? ' Ratings updated.' : ''}${r.bad ? ` ${r.bad} unreadable, skipped.` : ''}`);
  } catch (x) { toast(x.message); }
};
function drawHist() {
  const h = D.hist, me = h.filter(x => x.mode === 'bot'), w = me.filter(x => x.result.winner === x.me).length, d = me.filter(x => !x.result.winner).length;
  $('#hist').innerHTML = h.length ? `<p>Against the computer: <b>${w}</b> won, <b>${d}</b> drawn, <b>${me.length - w - d}</b> lost.</p>` + h.map((x, i) => { const s = x.result.why === 'open' ? '*' : !x.result.winner ? '½' : x.mode === 'bot' || x.mode === 'online' ? +(x.result.winner === x.me) : x.result.winner === 'w' ? '1–0' : '0–1'; return `<button data-i="${i}"><i>${s}</i><span>${x.mode === 'bot' ? BOTS[x.bot].name + ' · ' + BOTS[x.bot].elo : x.mode === 'online' ? RIVAL + ' · online' : x.mode === 'pgn' ? esc(x.names.join(' – ')) : 'Two-player game'}<small>${day(x)}, ${x.moves.length < 3 ? '1 move' : Math.ceil(x.moves.length / 2) + ' moves'}, ${WHY[x.result.why]}${x.review ? `, ${x.mode !== 'local' && x.mode !== 'pgn' && x.review.a[ix(x.me)] != null ? 'accuracy ' + x.review.a[ix(x.me)].toFixed(1) : 'reviewed'}` : ''}</small></span>${x.result.delta != null ? `<b>${x.result.delta >= 0 ? '+' : '−'}${Math.abs(x.result.delta)}</b>` : ''}</button>`; }).join('') : '<p>Finished games show up here, ready to review. The first one appears as soon as you finish playing.</p>';
}
$('#hist').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (busy()) return toast('Finish your current game first.'); const x = D.hist[b.dataset.i]; openGame(x); };

/* ---------- dialogs and commands ---------- */
const closeAll = () => $$('dialog[open]').forEach(d => d.close());
let tt; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2600); };
function confirmBox(h, p, yes, fn) { const d = $('#ask'); d.children[0].textContent = h; d.children[1].textContent = p; d.children[2].innerHTML = '<button data-close>No, go back</button><button class="main" data-yes></button>'; const y = d.querySelector('[data-yes]'), g = G; y.textContent = yes; y.onclick = () => { d.close(); if (g === G && !G.result) fn(); }; d.showModal(); }
function overDialog() {
  closeAll(); const d = $('#over'), [h, p] = resultText(), r = G.result; d.children[0].textContent = h;
  d.children[1].textContent = p[0].toUpperCase() + p.slice(1) + '.' + (r.delta != null ? ` ${CATN[r.cat]}: ${D.elo[r.cat]} (${r.delta >= 0 ? '+' : '−'}${Math.abs(r.delta)})` : '');
  d.children[2].innerHTML = btn('doreview', 'Review', 'main', !last()) + (G.mode === 'watch' ? '' : btn('rematch', 'Rematch')) + btn('new', 'New game'); const g = G; setTimeout(() => { if (g === G && G.result && tab !== 'review' && !d.open) d.showModal(); }, 500);
}
const ACT = {
  resign, abort, hint, draw: offerDraw, undo: takeback, new: () => show('new'), review: () => show('review'), doreview: review,
  rematch: () => { if (G.mode === 'online') return askRematch(); const { mode, bot, tc, rated, start } = G, me = other(G.me); create({ mode, bot, tc, rated, start, me }); saveCur(); show('game'); sound('start'); botTurn(); },
  pgn: () => copy(pgn(), 'PGN'), fen: () => copy(fenAt(view), 'FEN'),
  free: () => { const s = G.start, m = G.idle ? [] : ucis(), v = view, f = flip; D.cur = null; store(); create({ mode: 'free', start: s, moves: m }); view = Math.min(v, last()); flip = f; show('review'); },
  claim: () => canClaim() && setEnd('left'), unwatch: () => { preview(); show('new'); },
  train: () => startTrain(), traingameonly: () => startTrain(F.idOf(G)), trainnext: nextTrain, solution, trainstop: () => endTrain(''), traintab: () => show('train'), batch: reviewAll, batchstop: () => { cancel(); drawTrain(); },
  traingame: () => { const { x, i } = T; T = null; openGame(x); go(i + 1); },
  backup: saveBackup, restore: () => $('#backupfile').click(),
  reset: () => { create({ mode: 'free' }); show('review'); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { if (e.target.matches?.('dialog')) e.target.close(); return; }
  if (b.dataset.act) { closeAll(); ACT[b.dataset.act](); } else if (b.dataset.tab) show(b.dataset.tab); else if ('side' in b.dataset) setSide(b.dataset.side); else if (b.dataset.ply) go(+b.dataset.ply); else if ('close' in b.dataset) b.closest('dialog').close();
  else if (b.dataset.nav) ({ first: () => go(0), prev: () => go(view - 1), next: () => go(view + 1), end: () => go(last()), flip: turnBoard })[b.dataset.nav]();
});
const turnBoard = () => { flip = !flip; render(); };
document.addEventListener('keydown', e => {
  if (e.target.closest('input:not([type=checkbox]),textarea,dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
  const f = { ArrowLeft: () => go(view - 1), ArrowRight: () => go(view + 1), Home: () => go(0), End: () => go(last()), f: turnBoard, F: turnBoard, Escape: () => { premoves = []; sel = null; render(); } }[e.key]; if (f) { e.preventDefault(); f(); }
});
$('#typed').onsubmit = $('#trainform').onsubmit = e => {
  e.preventDefault(); const i = e.target.querySelector('input'); if (!i.value.trim()) return; if (G.mode !== 'free' && !atEnd()) go(last());
  if (!mover() || isPre()) return toast('Wait for your turn.'); const m = shown.parse(i.value); if (!m) return toast('That move is not legal here.'); i.value = ''; commit(shown.uci(m));
};
$('#load').onsubmit = e => {
  e.preventDefault(); const err = $('#loaderr'); err.textContent = '';
  if (busy()) return err.textContent = 'Finish your current game first.';
  try { const o = F.read($('#loadin').value); $('#loadin').value = ''; if (o.mode) importGame(o); else { create({ mode: 'free', ...o }); show('review'); } } catch (x) { err.textContent = x.message; }
};
$('#btn-settings').onclick = () => $('#settings').showModal();
const SWITCHES = ['sound', 'legal', 'premove', 'queen', 'confirm', 'flip'], switches = () => SWITCHES.forEach(k => $('#s-' + k).checked = D.set[k]);
switches(); for (const k of SWITCHES) { const i = $('#s-' + k); i.onchange = () => { D.set[k] = i.checked; store(); render(); }; }
function theme() { const t = THEMES[D.set.theme] || THEMES.sea, r = document.documentElement.style; r.setProperty('--light', t[1]); r.setProperty('--dark', t[2]); $('#themes').innerHTML = Object.entries(THEMES).map(([k, [n, a, b]]) => `<button data-k="${k}" aria-pressed="${k === D.set.theme}"><i style="background:conic-gradient(${a} 25%,${b} 0 50%,${a} 0 75%,${b} 0) 0 0/34px 34px"></i>${n}</button>`).join(''); }
$('#themes').onclick = e => { const b = e.target.closest('button'); if (b) { D.set.theme = b.dataset.k; store(); theme(); } };

/* ---------- online play through a link ----------
   The link carries a random key after the #: it encrypts everything (AES-GCM) and yields the room address.
   Each player publishes their OWN full state (moves, draw offer, ending) as a retained message on two public
   MQTT brokers: one reachable broker is enough, and reloading the page brings the game back.
     <room>/h        whoever created the link: decides color, time control and who takes the seat
     <room>/g/<id>   whoever opened it; the first to arrive plays, the others watch
     <room>/p/<id>   who is connected ('h' for the creator); the broker itself reports a connection that drops */
const RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'], LIB = 'mqtt.min.js', KEEP = { messageExpiryInterval: 172800 };
const b64 = b => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, ''), unb = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const rnd = n => b64(crypto.getRandomValues(new Uint8Array(n)));
let net = null; // { d: persistent state, key, room, clients, people, up, peer, on }
const RIVAL = 'Opponent', busy = () => playing() && !G.idle && (last() > 0 || G.mode === 'online'), flow = Online.flow;
const linkOf = d => location.href.split('#')[0] + '#' + d.secret;
const mqttLib = () => window.mqtt ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = no; document.head.append(s); });
const myId = d => d.host ? 'h' : d.u, rivalId = d => d.host ? d.guest : 'h';
async function seal(n, o) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, n.key, new TextEncoder().encode(JSON.stringify(o)));
  const buf = new Uint8Array(12 + c.byteLength); buf.set(iv); buf.set(new Uint8Array(c), 12); return b64(buf);
}
const unseal = async (n, s) => { const b = unb(s); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, n.key, b.slice(12)))); };
async function push() {
  const n = net; if (!n || n.d.watch) return; n.d.s++; store(); const latest = n.latest = {};
  const o = n.d.host ? { ...n.d, secret: undefined } : { u: n.d.u, s: n.d.s, n: n.d.n, want: n.d.want, mine: n.d.mine }, body = window.LOCAL_RELAY ? JSON.stringify(o) : await seal(n, o);
  if (n.latest !== latest || n.d.watch) return; // a newer state is already on its way
  n.sent = body; n.clients.forEach(c => emit(n, c));
}
const emit = (n, c) => c.connected && n.sent && c.publish(`${n.room}/${n.d.host ? 'h' : 'g/' + n.d.u}`, n.sent, { qos: 1, retain: true, properties: KEEP });

// connection of this browser. n.gap: how long it was cut off before it last came back
function online(n, up) {
  if (up && !n.up) { n.gap = Date.now() - n.heard; n.gapAt = Date.now(); n.people.fresh(); }
  if (up) n.heard = Date.now(); n.up = up; if (n.on) drawNet(); else drawLobby();
}
const saveHeard = () => { if (net?.on && net.up) D.heard = { s: net.d.secret, at: Date.now() }; };

// with server.js moves go through it: no public brokers, and it works over plain http on a home network
function localRelay(n) {
  const url = () => `r/${n.d.secret}/${n.d.host ? 'h' : (n.d.watch ? 'w/' : 'g/') + n.d.u}`, wait = ms => new Promise(r => setTimeout(r, ms)), stop = new AbortController(); let on = true, v = -1;
  const c = { connected: true, end: () => { on = false; stop.abort(); }, publish: async (_, body) => { for (let i = 0; i < 30; i++) { if (body !== n.sent) return; try { if ((await fetch(url(), { method: 'POST', body })).ok) return; } catch { } await wait(1500); } } };
  n.clients.push(c); push();
  (async () => {
    while (on) try {
      const q = await fetch(url() + '?v=' + v, { signal: stop.signal }); if (!q.ok) throw 0; const j = await q.json(); if (n !== net) break;
      if (j.v < v) emit(n, c); // the server was restarted: publish again
      v = j.v; n.state = 'ok'; online(n, true); for (const m of j.msgs) try { receive(JSON.parse(m)); } catch { }
      if (n !== net) break; n.people.list(0, (j.here || []).map(k => k === 'h' ? k : k.slice(2)), [rivalId(n.d)].filter(Boolean)); if (n.on) drawNet();
    } catch { if (n === net) online(n, false); await wait(1500); v = -1; if (on) emit(n, c); }
  })();
}
async function open(d) {
  leave(); D.net = d; store();
  const n = net = { d, clients: [], people: Online.presence(() => performance.now()), all: new Map(), peer: null, last: 0, state: 'load', up: false, gap: 0, gapAt: 0, heard: D.heard?.s === d.secret ? D.heard.at : Date.now() };
  history.replaceState(null, '', '#' + d.secret); drawLobby();
  if (window.LOCAL_RELAY) return localRelay(n);
  const conn = rnd(6); let here;
  try {
    const raw = unb(d.secret); n.key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
    n.room = 'open-chess/' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', raw))].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join('');
    here = await seal(n, { id: myId(d), conn, on: true }); n.bye = await seal(n, { id: myId(d), conn, on: false });
    await mqttLib();
  } catch { if (n === net) { n.state = 'none'; drawLobby(); } return; }
  if (n !== net) return;
  setTimeout(() => { if (n === net && n.state === 'load') { n.state = 'slow'; drawLobby(); } }, 12000);
  n.presence = `${n.room}/p/${myId(d)}`;
  RELAYS.forEach((url, src) => {
    const c = mqtt.connect(url, { protocolVersion: 5, clientId: 'sc' + rnd(9), reconnectPeriod: 2500, connectTimeout: 10000, keepalive: 30, will: { topic: n.presence, payload: n.bye, qos: 1, retain: true, properties: KEEP } }); n.clients.push(c);
    const greet = () => c.publish(n.presence, here, { qos: 1, retain: true, properties: KEEP });
    c.on('connect', () => {
      if (n !== net) return; c.subscribe([n.room + '/p/+', ...(d.host ? [] : [n.room + '/h']), ...(d.host || d.watch ? [n.room + '/g/+'] : [])], { qos: 1 });
      n.state = 'ok'; greet(); online(n, true); n.sent ? emit(n, c) : push();
    });
    c.on('packetreceive', p => { if (n.up && p.cmd !== 'connack') n.heard = Date.now(); });
    c.on('close', () => { n.people.drop(src); if (n === net && n.up) online(n, n.clients.some(x => x !== c && x.connected)); });
    c.on('message', async (topic, buf) => {
      try {
        const p = await unseal(n, buf.toString()); if (n !== net) return;
        if (!topic.startsWith(n.room + '/p/')) return receive(p);
        if (typeof p.id !== 'string' || topic !== `${n.room}/p/${p.id}`) return;
        if (p.id === myId(d)) { if (!p.on && c.connected) greet(); return; } // the goodbye of an earlier connection of mine
        n.people.set(p.id, src, p.conn, !!p.on); if (n.on) drawNet();
      } catch { }
    });
    c.on('error', () => { });
  });
}
function leave() {
  if (!net) return; const n = net; net = null; D.net = null; store(); history.replaceState(null, '', location.href.split('#')[0]);
  if (n.bye) n.clients.forEach(c => c.connected && c.publish(n.presence, n.bye, { qos: 1, retain: true, properties: KEEP }));
  setTimeout(() => n.clients.forEach(c => c.end()), 2500);
}
function receive(p) {
  const n = net, d = n.d; if (typeof p?.u !== 'string' || !Number.isInteger(p.s) || !Number.isInteger(p.n)) return;
  if (d.watch) return watching(p);
  if (d.host) { if (!d.guest) { d.guest = p.u; push(); } else if (d.guest !== p.u) return; }
  else {
    if (p.guest && p.guest !== d.u) return watch(p);
    if (p.guest !== d.u) return; d.hw = !!p.hw; d.tc = Online.clock(p.tc);
  }
  if (p.s <= n.last) return; n.last = p.s; n.peer = p;
  if (!n.on) return begin();
  if (G.mode !== 'online') return;
  // rematch: starts once both want it, with colors swapped
  if (G.result && (p.n === d.n + 1 || p.want === d.n + 1 && d.want === d.n + 1)) return next();
  if (p.n === d.n) { G.theirs = flow(p.mine); resume(); if (!G.result) sync(); reply(); }
  if (G.result) { if (rematchAsked() && !n.told) { n.told = true; toast('Your opponent wants a rematch.'); $$('#over [data-act=rematch]').forEach(b => b.textContent = 'Accept rematch'); } render(); }
}
const rematchAsked = () => !!net?.peer && net.peer.want === net.d.n + 1;
function next() { const d = net.d; d.n++; d.mine = flow(); push(); begin(); }
function askRematch() { if (!net) return toast('Your opponent is no longer connected.'); net.d.want = net.d.n + 1; if (rematchAsked()) return next(); push(); toast('Rematch offered.'); }
const hostWhite = d => !!d.hw !== (d.n % 2 === 1); // color of whoever created the link
function begin() {
  const n = net, d = n.d; n.on = true; n.told = false; if (n.peer.n > d.n) { d.n = n.peer.n; d.mine = flow(); }
  if (!n.sentOn) { n.sentOn = true; push(); }
  create({ mode: 'online', me: d.host === hostWhite(d) ? 'w' : 'b', tc: d.tc, rated: true, gid: d.secret.slice(0, 8) + d.n, when: d.at });
  G.mine = d.mine = flow(d.mine); G.theirs = n.peer.n === d.n ? flow(n.peer.mine) : flow(); G.ready = true; D.cur = null; store();
  show('game'); sound('start'); resume(); sync(true); reply();
}
function setEnd(why) { if (G.result || !G.ready) return; const m = G.mine; m.end = why; m.at = last(); if (Online.CLAIMS.includes(why)) m.tries++; push(); endCheck(); }
function endCheck() {
  for (const c of 'wb') {
    const s = c === G.me ? G.mine : G.theirs, o = c === G.me ? G.theirs : G.mine, w = other(c); if (!s.end || G.result || !Online.counts(s, o, c === G.me || G.mode === 'watch', last())) continue;
    const timed = x => { G.clk[ix(other(x))] = 0; G.pos.weak(ix(x)) ? finish(null, 'timeweak') : finish(x, 'time'); };
    ({ resign: () => finish(w, 'resign'), flag: () => timed(w), claim: () => timed(c), gone: () => finish(w, 'left'), left: () => finish(c, 'left'), agreed: () => finish(null, 'agreed'), abort: () => finish(null, 'abort') })[s.end]();
  }
}
// the opponent claims the win: concede it or turn it down
function reply() {
  if (G.mode !== 'online') return; const n = net, m = G.mine, t = G.theirs, at = Math.min(t.at ?? last(), last());
  const clk = G.tc && at > 0 && (at % 2 ? 'b' : 'w') === G.me ? at === last() ? timeLeft(G.me) : G.recs[at - 1].clk[ix(G.me)] : null;
  const yes = Online.answer(t, m, !!G.result, clk, Date.now() - n.gapAt < 15000 ? n.gap : 0); if (yes === null) return;
  if (yes) return setEnd(t.end === 'claim' ? 'flag' : 'gone');
  m.deny = t.tries; m.left = Math.round(timeLeft(G.me)); push(); if (!G.result) toast('Your opponent claimed the win, but you are still here: the game goes on.');
}
// my claim was turned down: back to the game
function resume() {
  if (!Online.denied(G.mine, G.theirs)) return; const over = G.result, r = ix(other(G.me)); G.mine.end = G.mine.at = null; push(); if (!over) return;
  saved.pull(); D.hist = D.hist.filter(x => x.gid !== G.gid); G.result = G.review = null; cancel(); closeAll();
  if (G.tc) { G.clk = last() ? [...G.recs.at(-1).clk] : [G.tc[0] * 1000, G.tc[0] * 1000]; if (turn() !== G.me && G.theirs.left !== null) G.clk[r] = Math.min(G.clk[r], G.theirs.left); }
  G.t0 = performance.now(); view = last(); mark(); show('game'); toast('Your opponent is back: the game goes on.');
}
const offered = () => G.mode === 'online' && !G.result && G.theirs.offer === G.mine.m.length && last() > 1;
function mark() { if (G.mode !== 'online') return; D.since = { gid: G.gid, n: last(), at: Date.now() }; store(); }
function sync(first) {
  let n = 0, m0 = 0, st = null;
  while (!G.result && !st) {
    const c = turn(), i = ix(c), mv = (c === G.me ? G.mine : G.theirs).m[last() >> 1], m = mv && G.pos.find(mv.u); if (!m) break;
    if (G.tc) G.clk[i] = Math.min(mv.c, G.clk[i] + G.tc[1] * 1000);
    record(m); m0 = m; n++; st = G.pos.status();
  }
  if (n) {
    view = last(); sel = null; hintArrow = null; G.t0 = performance.now();
    if (first && D.since?.gid === G.gid && D.since.n === last()) G.t0 -= Math.max(0, Date.now() - D.since.at); else mark();
    if (!first) moveSound(m0, st);
    if (st) return finish(st.type === 'mate' ? other(turn()) : null, st.type);
  }
  endCheck(); if (G.result) return; render();
  if (offered() && G.told !== G.theirs.offer) { G.told = G.theirs.offer; toast('Your opponent offers a draw.'); }
  if (n && duel() && turn() === G.me) runPremove();
}

/* watching: whoever opens the link once both seats are taken. They receive both states and publish only their presence */
function watch(p) {
  const n = net, d = n.d; d.watch = true; d.mine = undefined; store();
  if (!window.LOCAL_RELAY) for (const c of n.clients) if (c.connected) { c.publish(`${n.room}/g/${d.u}`, '', { qos: 1, retain: true }); c.subscribe(n.room + '/g/+', { qos: 1 }); }
  n.sent = null; toast('Both seats are taken: you are watching.'); watching(p);
}
function watching(p) {
  const n = net; if (p.s <= (n.all.get(p.u)?.s ?? -1) || n.all.size >= 50 && !n.all.has(p.u)) return; n.all.set(p.u, p);
  if ('hw' in p) n.host = p; const h = n.host; if (!h?.guest || p !== h && p.u !== h.guest) return;
  const g = n.all.get(h.guest), mine = flow(h.mine), theirs = g?.n === h.n ? flow(g.mine) : flow();
  const back = G.mode === 'watch' && G.result && ['time', 'timeweak', 'left'].includes(G.result.why) && (Online.denied(G.mine, theirs) || Online.denied(G.theirs, mine)), first = !n.on || n.n !== h.n || back;
  if (first) {
    n.on = true; n.n = h.n; create({ mode: 'watch', me: hostWhite(h) ? 'w' : 'b', tc: Online.clock(h.tc), rated: true, gid: n.d.secret.slice(0, 8) + h.n });
    G.ready = true; G.mine = mine; G.theirs = theirs; show('game');
  }
  G.mine = mine; G.theirs = theirs; if (!G.result) sync(first);
}

/* who is connected, on screen */
const awayFor = c => { const n = net; if (!n?.up || !['online', 'watch'].includes(G.mode)) return 0; const id = G.mode === 'online' ? c === G.me ? null : rivalId(n.d) : c === G.me ? 'h' : n.host?.guest, t = id ? n.people.away(id) : 0; return t > 4000 ? t : 0; };
const canClaim = () => G.mode === 'online' && !G.result && last() > 1 && awayFor(other(G.me)) >= Online.AWAY;
const watchers = () => net?.up && net.on ? net.people.others([myId(net.d), ...(net.d.watch ? ['h', net.host?.guest] : [rivalId(net.d)])]) : 0;
let netShown = '';
function drawNet() {
  const k = net?.on ? [net.up, !!awayFor('w'), !!awayFor('b'), canClaim(), watchers()].join() : ''; if (k === netShown) return;
  netShown = k; drawPlayers(); drawActs(); $('#status').textContent = statusText();
}
setInterval(drawNet, 1000);

function drawLobby() {
  const el = $('#lobby'), on = D.setup.mode === 'online', w = net && !net.on, b = $('#start'); el.hidden = !on && !w; b.hidden = !!w; $('#timebox').hidden = $('#mode').hidden = !!w; if (w) $('#bots').hidden = $('#colorbox').hidden = $('#ratedbox').hidden = true;
  b.textContent = on ? 'Create link' : 'Start game';
  if (!w) { el.innerHTML = on ? '<p>Create a link and send it to anyone: the first person to open it plays against you, anyone after that can watch. No sign-up needed.</p>' : ''; return; }
  const t = { load: 'Connecting…', slow: 'The connection is taking a while. Still trying.', none: 'Could not connect. Check your connection and reload the page.' }[net.state];
  el.innerHTML = (net.d.host ? `<p><b>Send this link to your opponent</b></p><input id="invite" readonly aria-label="Invite link"><div class="acts"><button id="copylink" class="main">Copy link</button></div><p>${t || 'Waiting for someone to open it. The game starts by itself: keep this page open.'}</p>` : `<p><b>${t || 'Joining the game…'}</b></p>${t ? '' : '<p>If nothing happens, whoever invited you needs to reopen their page.</p>'}`) + `<div class="acts"><button id="unlink">${net.d.host ? 'Cancel' : 'Leave'}</button></div>`;
  const i = $('#invite'); if (i) { i.value = linkOf(net.d); i.onclick = () => i.select(); $('#copylink').onclick = async () => { try { await navigator.clipboard.writeText(i.value); toast('Link copied.'); } catch { i.select(); toast('Select and copy the link.'); } }; }
  $('#unlink').onclick = () => { leave(); show('new'); };
}
function invite() { const c = D.setup.color, t = TIMES[D.setup.time]; open({ secret: rnd(32), host: true, u: rnd(9), guest: null, hw: c === 'r' ? Math.random() < .5 : c === 'w', tc: t ? [t[1], t[2]] : null, at: Date.now(), n: 0, want: 0, s: 0, mine: flow() }); }
function connect() {
  const h = location.hash.slice(1), ok = /^[\w-]{43}$/.test(h);
  if (D.net && (!ok || h === D.net.secret)) open(D.net);
  else if (ok) { show('new'); open({ secret: h, host: false, u: rnd(9), at: Date.now(), n: 0, want: 0, s: 0, mine: flow() }); }
}
addEventListener('hashchange', () => { if (/^#[\w-]{43}$/.test(location.hash) && location.hash.slice(1) !== net?.d.secret) location.reload(); });

/* ---------- startup ---------- */
theme();
// changes saved by another tab
addEventListener('storage', e => { if (e.key !== KEY || !saved.pull()) return; theme(); switches(); if (tab === 'history') drawHist(); if (!drag && !$('.promo')) render(); });
// a saved game is resumed only if no other tab is playing it
const tabs = window.BroadcastChannel && new BroadcastChannel(KEY), here = () => ({ cur: D.cur?.when, net: net?.d.secret });
const openGames = () => new Promise(ok => {
  const got = []; if (!tabs) return ok(got);
  tabs.onmessage = e => { if (e.data === 'who') tabs.postMessage(here()); else got.push(e.data); };
  tabs.postMessage('who'); setTimeout(() => ok(got), D.cur || D.net ? 200 : 0);
});
(async () => {
  const asked = openGames(), cur = saved.release('cur'), old = saved.release('net');
  preview(); show('new');
  if (cur || old) {
    const got = await asked, taken = old && got.some(x => x.net === old.secret);
    if (cur && G.idle && !got.some(x => x.cur === cur.when)) { saved.reclaim('cur', cur); create({ ...cur }); show('game'); toast('Game resumed where you left off.'); botTurn(); }
    if (taken && location.hash.slice(1) === old.secret) return toast('This game is already open in another tab.');
    if (old && !taken && !net) saved.reclaim('net', old);
  }
  connect();
})();
}
