/* Chess engine: full rules + alpha-beta search.
   A factory with no external dependencies, so the same source runs
   in the page, in a Web Worker (through a blob) and in Node for the tests. */
function ChessEngine() {
  'use strict';
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;            // black = type | 8
  const EP = 1, CASTLE = 2, DOUBLE = 4;                       // move flags
  const LET = ' PNBRQK', FILES = 'abcdefgh';
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const KN = [31, 33, 14, 18, -31, -33, -14, -18], DI = [15, 17, -15, -17], OR = [1, -1, 16, -16], ALL = [...DI, ...OR];
  const VAL = [0, 100, 320, 330, 500, 950, 0];

  // move: from(7) | to<<7 | promotion<<14 | flags<<17 | captured<<20
  const from = m => m & 127, to = m => (m >> 7) & 127, promo = m => (m >> 14) & 7, flag = m => (m >> 17) & 7, cap = m => (m >> 20) & 15;
  const mk = (f, t, c = 0, p = 0, fl = 0) => f | t << 7 | p << 14 | fl << 17 | c << 20;
  const name = s => FILES[s & 7] + ((s >> 4) + 1);
  const sq = n => FILES.indexOf(n[0]) + (n.charCodeAt(1) - 49) * 16;

  // PeSTO piece-square tables (a8 first)
  const MGV = [0, 82, 337, 365, 477, 1025, 0], EGV = [0, 94, 281, 297, 512, 936, 0], PH = [0, 0, 1, 1, 2, 4, 0];
  const MG = [0,
    [0,0,0,0,0,0,0,0,98,134,61,95,68,126,34,-11,-6,7,26,31,65,56,25,-20,-14,13,6,21,23,12,17,-23,-27,-2,-5,12,17,6,10,-25,-26,-4,-4,-10,3,3,33,-12,-35,-1,-20,-23,-15,24,38,-22,0,0,0,0,0,0,0,0],
    [-167,-89,-34,-49,61,-97,-15,-107,-73,-41,72,36,23,62,7,-17,-47,60,37,65,84,129,73,44,-9,17,19,53,37,69,18,22,-13,4,16,13,28,19,21,-8,-23,-9,12,10,19,17,25,-16,-29,-53,-12,-3,-1,18,-14,-19,-105,-21,-58,-33,-17,-28,-19,-23],
    [-29,4,-82,-37,-25,-42,7,-8,-26,16,-18,-13,30,59,18,-47,-16,37,43,40,35,50,37,-2,-4,5,19,50,37,37,7,-2,-6,13,13,26,34,12,10,4,0,15,15,15,14,27,18,10,4,15,16,0,7,21,33,1,-33,-3,-14,-21,-13,-12,-39,-21],
    [32,42,32,51,63,9,31,43,27,32,58,62,80,67,26,44,-5,19,26,36,17,45,61,16,-24,-11,7,26,24,35,-8,-20,-36,-26,-12,-1,9,-7,6,-23,-45,-25,-16,-17,3,0,-5,-33,-44,-16,-20,-9,-1,11,-6,-71,-19,-13,1,17,16,7,-37,-26],
    [-28,0,29,12,59,44,43,45,-24,-39,-5,1,-16,57,28,54,-13,-17,7,8,29,56,47,57,-27,-27,-16,-16,-1,17,-2,1,-9,-26,-9,-10,-2,-4,3,-3,-14,2,-11,-2,-5,2,14,5,-35,-8,11,2,8,15,-3,1,-1,-18,-9,10,-15,-25,-31,-50],
    [-65,23,16,-15,-56,-34,2,13,29,-1,-20,-7,-8,-4,-38,-29,-9,24,2,-16,-20,6,22,-22,-17,-20,-12,-27,-30,-25,-14,-36,-49,-1,-27,-39,-46,-44,-33,-51,-14,-14,-22,-46,-44,-30,-15,-27,1,7,-8,-64,-43,-16,9,8,-15,36,12,-54,8,-28,24,14]];
  const EG = [0,
    [0,0,0,0,0,0,0,0,178,173,158,134,147,132,165,187,94,100,85,67,56,53,82,84,32,24,13,5,-2,4,17,17,13,9,-3,-7,-7,-8,3,-1,4,7,-6,1,0,-5,-1,-8,13,8,8,10,13,0,2,-7,0,0,0,0,0,0,0,0],
    [-58,-38,-13,-28,-31,-27,-63,-99,-25,-8,-25,-2,-9,-25,-24,-52,-24,-20,10,9,-1,-9,-19,-41,-17,3,22,22,22,11,8,-18,-18,-6,16,25,16,17,4,-18,-23,-3,-1,15,10,-3,-20,-22,-42,-20,-10,-5,-2,-20,-23,-44,-29,-51,-23,-15,-22,-18,-50,-64],
    [-14,-21,-11,-8,-7,-9,-17,-24,-8,-4,7,-12,-3,-13,-4,-14,2,-8,0,-1,-2,6,0,4,-3,9,12,9,14,10,3,2,-6,3,13,19,7,10,-3,-9,-12,-3,8,10,13,3,-7,-15,-14,-18,-7,-1,4,-9,-15,-27,-23,-9,-23,-5,-9,-16,-5,-17],
    [13,10,18,15,12,12,8,5,11,13,13,11,-3,3,8,3,7,7,7,5,4,-3,-5,-3,4,3,13,1,2,1,-1,2,3,5,8,4,-5,-6,-8,-11,-4,0,-5,-1,-7,-12,-8,-16,-6,-6,0,2,-9,-9,-11,-3,-9,2,3,-1,-5,-13,4,-20],
    [-9,22,22,27,27,19,10,20,-17,20,32,41,58,25,30,0,-20,6,9,49,47,35,19,9,3,22,24,45,57,40,57,36,-18,28,19,47,31,34,39,23,-16,-27,15,6,9,17,10,5,-22,-23,-30,-16,-16,-23,-36,-32,-33,-28,-22,-43,-5,-32,-20,-41],
    [-74,-35,-18,-18,-11,15,4,-17,-12,17,14,17,17,38,23,11,10,17,23,15,20,45,44,13,-8,22,24,27,26,33,26,3,-18,-4,21,24,27,23,9,-11,-19,-3,11,21,23,16,7,-9,-27,-11,4,13,14,4,-5,-17,-53,-34,-21,-11,-28,-14,-24,-43]];
  const T_MG = [], T_EG = [];
  for (let p = 0; p < 15; p++) {
    T_MG[p] = new Int32Array(128); T_EG[p] = new Int32Array(128);
    const t = p & 7; if (!t || t > 6) continue;
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const i = p & 8 ? r * 8 + f : (7 - r) * 8 + f, s = p & 8 ? -1 : 1;
      T_MG[p][r * 16 + f] = s * (MGV[t] + MG[t][i]); T_EG[p][r * 16 + f] = s * (EGV[t] + EG[t][i]);
    }
  }
  // deterministic Zobrist keys
  let seed = 0x9E3779B9 | 0;
  const rnd = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return seed | 0; };
  const table = n => Int32Array.from({ length: n }, rnd);
  const ZL = table(2048), ZH = table(2048), ZCL = table(16), ZCH = table(16), ZEL = table(8), ZEH = table(8), ZSL = rnd(), ZSH = rnd();
  const CM = new Uint8Array(128).fill(15);
  CM[sq('a1')] = 13; CM[sq('h1')] = 14; CM[sq('e1')] = 12; CM[sq('a8')] = 7; CM[sq('h8')] = 11; CM[sq('e8')] = 3;

  const TT = 1 << 18, ttK = new Int32Array(TT), ttM = new Int32Array(TT), ttS = new Int16Array(TT), ttD = new Int8Array(TT), ttF = new Uint8Array(TT);
  const MATE = 30000, STOP = { stop: true };

  class Game {
    constructor(fen = START) { this.S = new Int32Array(4096 * 6); this.load(fen); }

    load(fen) {
      const [pos, side = 'w', cas = '-', ep = '-', half = '0', full = '1'] = String(fen).trim().split(/\s+/);
      const rows = (pos || '').split('/');
      if (rows.length !== 8) throw new Error('The FEN must have 8 ranks.');
      const b = new Uint8Array(128), kings = [[], []];
      rows.forEach((row, i) => {
        let f = 0; const r = 7 - i;
        for (const ch of row) {
          if (/[1-8]/.test(ch)) { f += +ch; continue; }
          const t = LET.indexOf(ch.toUpperCase());
          if (t < 1 || f > 7) throw new Error('The FEN contains an invalid rank.');
          if (t === P && (r === 0 || r === 7)) throw new Error('A pawn cannot stand on the first or eighth rank.');
          const c = ch === ch.toLowerCase() ? 1 : 0;
          b[r * 16 + f] = t | c << 3; if (t === K) kings[c].push(r * 16 + f);
          f++;
        }
        if (f !== 8) throw new Error('The FEN contains an invalid rank.');
      });
      if (kings[0].length !== 1 || kings[1].length !== 1) throw new Error('There must be exactly one king per side.');
      if (!/^[wb]$/.test(side)) throw new Error('The FEN does not say whose move it is.');
      const s = side === 'w' ? 0 : 1;
      const old = this.b, oldK = this.k; this.b = b; this.k = [kings[0][0], kings[1][0]];
      if (this.attacked(this.k[s ^ 1], s)) { this.b = old; this.k = oldK; throw new Error('The side not to move is in check.'); }
      this.side = s; this.n = 0;
      let c = 0;
      if (b[4] === K) { if (cas.includes('K') && b[7] === R) c |= 1; if (cas.includes('Q') && b[0] === R) c |= 2; }
      if (b[116] === (K | 8)) { if (cas.includes('k') && b[119] === (R | 8)) c |= 4; if (cas.includes('q') && b[112] === (R | 8)) c |= 8; }
      this.castle = c;
      this.ep = -1;
      if (/^[a-h][36]$/.test(ep)) {
        const e = sq(ep), pawn = e + (s ? 16 : -16);
        if ((e >> 4) === (s ? 2 : 5) && !b[e] && b[pawn] === (P | (s ^ 1) << 3) && this.epUseful(pawn, s)) this.ep = e;
      }
      this.half = Math.max(0, parseInt(half) || 0); this.full = Math.max(1, parseInt(full) || 1);
      this.mg = this.eg = this.ph = this.lo = this.hi = 0;
      for (let i = 0; i < 128; i++) if (!(i & 0x88) && b[i]) { const p = b[i]; b[i] = 0; this.put(i, p); }
      if (s) { this.lo ^= ZSL; this.hi ^= ZSH; }
      this.lo ^= ZCL[c]; this.hi ^= ZCH[c];
      if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; }
      this.keys = [this.key()];
      return this;
    }
    put(s, p) { this.b[s] = p; this.mg += T_MG[p][s]; this.eg += T_EG[p][s]; this.ph += PH[p & 7]; this.lo ^= ZL[p << 7 | s]; this.hi ^= ZH[p << 7 | s]; }
    rem(s) { const p = this.b[s]; this.b[s] = 0; this.mg -= T_MG[p][s]; this.eg -= T_EG[p][s]; this.ph -= PH[p & 7]; this.lo ^= ZL[p << 7 | s]; this.hi ^= ZH[p << 7 | s]; return p; }
    epUseful(pawn, s) { const p = P | s << 3, l = pawn - 1, r = pawn + 1; return !(l & 0x88) && this.b[l] === p || !(r & 0x88) && this.b[r] === p; }

    fen() {
      let out = '';
      for (let r = 7; r >= 0; r--) {
        let e = 0;
        for (let f = 0; f < 8; f++) {
          const p = this.b[r * 16 + f];
          if (!p) { e++; continue; }
          if (e) { out += e; e = 0; }
          out += p & 8 ? LET[p & 7].toLowerCase() : LET[p & 7];
        }
        if (e) out += e; if (r) out += '/';
      }
      const c = 'KQkq'.split('').filter((_, i) => this.castle >> i & 1).join('') || '-';
      return `${out} ${'wb'[this.side]} ${c} ${this.ep < 0 ? '-' : name(this.ep)} ${this.half} ${this.full}`;
    }
    // repetition key: en passant counts only if the capture is actually legal
    key() {
      const a = this.fen().split(' ');
      if (a[3] !== '-' && !this.legal().some(m => flag(m) & EP)) a[3] = '-';
      return a.slice(0, 4).join(' ');
    }

    attacked(s, by) {
      const b = this.b, c = by << 3, d = by ? 16 : -16;
      let t = s + d - 1; if (!(t & 0x88) && b[t] === (P | c)) return true;
      t = s + d + 1; if (!(t & 0x88) && b[t] === (P | c)) return true;
      for (let i = 0; i < 8; i++) {
        t = s + KN[i]; if (!(t & 0x88) && b[t] === (N | c)) return true;
        t = s + ALL[i]; if (!(t & 0x88) && b[t] === (K | c)) return true;
      }
      for (let i = 0; i < 8; i++) {
        const st = ALL[i], sl = (i < 4 ? B : R) | c, q = Q | c;
        for (t = s + st; !(t & 0x88); t += st) { const p = b[t]; if (p) { if (p === sl || p === q) return true; break; } }
      }
      return false;
    }
    check() { return this.attacked(this.k[this.side], this.side ^ 1); }

    gen(caps) {
      const b = this.b, us = this.side, c = us << 3, out = [];
      const fwd = us ? -16 : 16, home = us ? 6 : 1, last = us ? 0 : 7;
      const pawn = (f, t, cp, fl) => {
        if (t >> 4 === last) { out.push(mk(f, t, cp, Q)); if (!caps) out.push(mk(f, t, cp, N), mk(f, t, cp, R), mk(f, t, cp, B)); }
        else out.push(mk(f, t, cp, 0, fl));
      };
      for (let s = 0; s < 120; s++) {
        if (s & 0x88) { s += 7; continue; }
        const p = b[s]; if (!p || (p & 8) !== c) continue;
        const t = p & 7;
        if (t === P) {
          const a = s + fwd;
          if (!b[a] && (!caps || a >> 4 === last)) {
            pawn(s, a, 0, 0);
            if (!caps && s >> 4 === home && !b[a + fwd]) out.push(mk(s, a + fwd, 0, 0, DOUBLE));
          }
          for (let d = -1; d <= 1; d += 2) {
            const x = a + d; if (x & 0x88) continue;
            if (b[x] && (b[x] & 8) !== c) pawn(s, x, b[x], 0);
            else if (x === this.ep) out.push(mk(s, x, P | (c ^ 8), 0, EP));
          }
        } else if (t === N || t === K) {
          const D = t === N ? KN : ALL;
          for (let i = 0; i < 8; i++) {
            const x = s + D[i]; if (x & 0x88) continue;
            const q = b[x]; if (q ? (q & 8) !== c : !caps) out.push(mk(s, x, q));
          }
          if (t === K && !caps) {
            const rk = us ? 112 : 0, r = this.castle >> (us * 2);
            if (r & 3 && s === rk + 4 && !this.attacked(s, us ^ 1)) {
              if (r & 1 && !b[rk + 5] && !b[rk + 6] && !this.attacked(rk + 5, us ^ 1)) out.push(mk(s, rk + 6, 0, 0, CASTLE));
              if (r & 2 && !b[rk + 3] && !b[rk + 2] && !b[rk + 1] && !this.attacked(rk + 3, us ^ 1)) out.push(mk(s, rk + 2, 0, 0, CASTLE));
            }
          }
        } else {
          const D = t === B ? DI : t === R ? OR : ALL;
          for (let i = 0; i < D.length; i++) for (let x = s + D[i]; !(x & 0x88); x += D[i]) {
            const q = b[x];
            if (!q) { if (!caps) out.push(mk(s, x)); continue; }
            if ((q & 8) !== c) out.push(mk(s, x, q));
            break;
          }
        }
      }
      return out;
    }
    // makes the move; returns false (and undoes it) if it leaves the king in check
    make(m) {
      const i = this.n * 6, S = this.S, us = this.side, f = from(m), t = to(m), fl = flag(m);
      S[i] = m; S[i + 1] = this.castle | (this.ep + 1) << 4; S[i + 2] = this.half; S[i + 3] = this.lo; S[i + 4] = this.hi; this.n++;
      if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; this.ep = -1; }
      if (fl & EP) this.rem(t + (us ? 16 : -16)); else if (cap(m)) this.rem(t);
      const p = this.rem(f); this.put(t, promo(m) ? promo(m) | us << 3 : p);
      if ((p & 7) === K) this.k[us] = t;
      if (fl & CASTLE) { const k = t > f; this.put(k ? t - 1 : t + 1, this.rem(k ? t + 1 : t - 2)); }
      const nc = this.castle & CM[f] & CM[t];
      if (nc !== this.castle) { this.lo ^= ZCL[nc] ^ ZCL[this.castle]; this.hi ^= ZCH[nc] ^ ZCH[this.castle]; this.castle = nc; }
      this.half = (p & 7) === P || cap(m) ? 0 : this.half + 1; if (us) this.full++;
      this.side = us ^ 1; this.lo ^= ZSL; this.hi ^= ZSH;
      if (fl & DOUBLE && this.epUseful(t, us ^ 1)) { this.ep = (f + t) >> 1; this.lo ^= ZEL[t & 7]; this.hi ^= ZEH[t & 7]; }
      if (this.attacked(this.k[us], us ^ 1)) { this.unmake(); return false; }
      return true;
    }
    unmake() {
      const i = --this.n * 6, S = this.S, m = S[i], us = this.side ^= 1;
      if (m) {
        const f = from(m), t = to(m), fl = flag(m);
        if (us) this.full--;
        let p = this.rem(t); if (promo(m)) p = P | us << 3;
        this.put(f, p); if ((p & 7) === K) this.k[us] = f;
        if (fl & EP) this.put(t + (us ? 16 : -16), cap(m)); else if (cap(m)) this.put(t, cap(m));
        if (fl & CASTLE) { const k = t > f; this.put(k ? t + 1 : t - 2, this.rem(k ? t - 1 : t + 1)); }
      }
      this.castle = S[i + 1] & 15; this.ep = (S[i + 1] >> 4) - 1; this.half = S[i + 2]; this.lo = S[i + 3]; this.hi = S[i + 4];
    }
    nullMove() {
      const i = this.n * 6, S = this.S;
      S[i] = 0; S[i + 1] = this.castle | (this.ep + 1) << 4; S[i + 2] = this.half; S[i + 3] = this.lo; S[i + 4] = this.hi; this.n++;
      if (this.ep >= 0) { this.lo ^= ZEL[this.ep & 7]; this.hi ^= ZEH[this.ep & 7]; this.ep = -1; }
      this.half++; this.side ^= 1; this.lo ^= ZSL; this.hi ^= ZSH;
    }
    legal() { return this.gen(false).filter(m => this.make(m) && (this.unmake(), true)); }

    // --- interface for the app ---
    play(m) { if (!this.make(m)) throw new Error('Illegal move'); this.keys.push(this.key()); }
    undo() { this.unmake(); this.keys.pop(); }
    uci(m) { return name(from(m)) + name(to(m)) + (promo(m) ? LET[promo(m)].toLowerCase() : ''); }
    find(u) { return this.legal().find(m => this.uci(m) === u) || 0; }
    pieces() { const o = {}; for (let s = 0; s < 120; s++) if (!(s & 0x88) && this.b[s]) o[name(s)] = (this.b[s] & 8 ? 'b' : 'w') + LET[this.b[s] & 7]; return o; }
    san(m) {
      const p = this.b[from(m)] & 7, leg = this.legal(); let s;
      if (flag(m) & CASTLE) s = to(m) > from(m) ? 'O-O' : 'O-O-O';
      else if (p === P) s = (cap(m) ? FILES[from(m) & 7] + 'x' : '') + name(to(m)) + (promo(m) ? '=' + LET[promo(m)] : '');
      else {
        const o = leg.filter(x => to(x) === to(m) && from(x) !== from(m) && (this.b[from(x)] & 7) === p);
        let d = '';
        if (o.length) d = !o.some(x => (from(x) & 7) === (from(m) & 7)) ? FILES[from(m) & 7] : !o.some(x => from(x) >> 4 === from(m) >> 4) ? String((from(m) >> 4) + 1) : name(from(m));
        s = LET[p] + d + (cap(m) ? 'x' : '') + name(to(m));
      }
      this.make(m); if (this.check()) s += this.legal().length ? '+' : '#'; this.unmake();
      return s;
    }
    parse(txt) {
      const n = t => t.replace(/[+#!?=\s]|e\.p\./g, '').replace(/0/g, 'O'), x = n(txt), leg = this.legal();
      return leg.find(m => n(this.san(m)) === x) || leg.find(m => this.uci(m) === txt.trim().toLowerCase()) || 0;
    }
    army(c) { const a = []; for (let s = 0; s < 120; s++) if (!(s & 0x88) && this.b[s] && this.b[s] >> 3 === c && (this.b[s] & 7) !== K) a.push(LET[this.b[s] & 7]); return a.sort().join(''); }
    // material that cannot force mate (the table commonly used in online play)
    weak(c) { return ['', 'B', 'N', 'NN'].includes(this.army(c)); }
    deadDraw() { if (this.ph > 2) return false; const a = this.army(0), b = this.army(1), one = x => x === '' || x === 'B' || x === 'N'; return one(a) && one(b) || a === 'NN' && !b || b === 'NN' && !a; }
    status() {
      if (!this.legal().length) return this.check() ? { type: 'mate', winner: this.side ^ 1 } : { type: 'stalemate' };
      if (this.deadDraw()) return { type: 'material' };
      const k = this.keys[this.keys.length - 1];
      if (this.keys.filter(x => x === k).length >= 3) return { type: 'repetition' };
      if (this.half >= 100) return { type: 'fifty' };
      return null;
    }
    // material gained by the side to move through captures on one square
    see(s) {
      let best = 0, v = 1e9;
      for (const m of this.gen(true)) if (to(m) === s) { const a = VAL[this.b[from(m)] & 7] || 2000; if (a < v) { if (this.make(m)) { this.unmake(); v = a; best = m; } } }
      if (!best) return 0;
      const g = VAL[cap(best) & 7]; this.make(best); const r = Math.max(0, g - this.see(s)); this.unmake();
      return r;
    }

    // --- evaluation and search ---
    eval() {
      const ph = Math.min(24, this.ph); let e = (this.mg * ph + this.eg * (24 - ph)) / 24;
      if (ph <= 8 && Math.abs(this.eg) > 350) { // won endgame: drive the enemy king to the edge
        const w = e > 0 ? 0 : 1, a = this.k[w], d = this.k[w ^ 1], f = d & 7, r = d >> 4;
        const edge = Math.max(3 - f, f - 4) + Math.max(3 - r, r - 4), dist = Math.abs((a & 7) - f) + Math.abs((a >> 4) - r);
        e += (w ? -1 : 1) * (edge * 10 + (14 - dist) * 4);
      }
      return (this.side ? -e : e) + 10 | 0;
    }
    order(ms, tm, ply) {
      const sc = new Int32Array(ms.length), k = this.kill[ply] || [0, 0];
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        sc[i] = m === tm ? 1e9 : cap(m) ? 1e7 + VAL[cap(m) & 7] * 16 - VAL[this.b[from(m)] & 7] + promo(m) : promo(m) === Q ? 9e6 : m === k[0] ? 8e6 : m === k[1] ? 7e6 : this.hist[(this.b[from(m)] << 7) | to(m)];
      }
      return sc;
    }
    pick(ms, sc, i) {
      let b = i; for (let j = i + 1; j < ms.length; j++) if (sc[j] > sc[b]) b = j;
      if (b !== i) { const m = ms[i], s = sc[i]; ms[i] = ms[b]; sc[i] = sc[b]; ms[b] = m; sc[b] = s; }
      return ms[i];
    }
    tick() { if ((++this.nodes & 1023) === 0 && this.canStop && Date.now() > this.end) throw STOP; }
    qs(a, b, ply) {
      this.tick();
      const chk = ply < 40 && this.check(); let best = -MATE + ply;
      if (!chk) { best = this.eval(); if (best >= b || ply > 90) return best; if (best > a) a = best; }
      const ms = this.gen(!chk), sc = this.order(ms, 0, ply);
      for (let i = 0; i < ms.length; i++) {
        const m = this.pick(ms, sc, i); if (!this.make(m)) continue;
        const s = -this.qs(-b, -a, ply + 1); this.unmake();
        if (s > best) { best = s; if (s > a) a = s; if (a >= b) break; }
      }
      return best;
    }
    isRep() { for (let i = this.n - 2, e = Math.max(0, this.n - this.half); i >= e; i -= 2) if (this.S[i * 6 + 3] === this.lo && this.S[i * 6 + 4] === this.hi) return true; return false; }
    ab(d, a, b, ply, nul) {
      this.tick();
      if (ply && (this.half >= 100 || this.isRep() || this.deadDraw())) return 0;
      const chk = this.check(); if (chk) d++;
      if (d <= 0) return this.qs(a, b, ply);
      if (ply > 80) return this.eval();
      const ix = this.lo & (TT - 1), hit = ttK[ix] === this.hi, pv = b - a > 1; let tm = 0;
      if (hit) {
        tm = ttM[ix];
        if (ply && ttD[ix] >= d) {
          let s = ttS[ix]; if (s > 29000) s -= ply; else if (s < -29000) s += ply;
          const f = ttF[ix]; if (f === 1 || f === 2 && s >= b || f === 3 && s <= a) return s;
        }
      }
      if (nul && !chk && !pv && d >= 3 && this.ph > 4 && this.eval() >= b) {
        this.nullMove(); const s = -this.ab(d - 3, -b, -b + 1, ply + 1, false); this.unmake();
        if (s >= b) return s > 29000 ? b : s;
      }
      const ms = this.gen(false), sc = this.order(ms, tm, ply), a0 = a; let best = -MATE * 2, bm = 0, n = 0;
      for (let i = 0; i < ms.length; i++) {
        const m = this.pick(ms, sc, i); if (!ply && this.skip.has(m)) continue;
        if (!this.make(m)) continue; n++;
        const quiet = !cap(m) && !promo(m); let s;
        if (n === 1) s = -this.ab(d - 1, -b, -a, ply + 1, true);
        else {
          const red = d >= 3 && n > 4 && quiet && !chk ? (n > 12 ? 2 : 1) : 0;
          s = -this.ab(d - 1 - red, -a - 1, -a, ply + 1, true);
          if (s > a && (red || s < b)) s = -this.ab(d - 1, -b, -a, ply + 1, true);
        }
        this.unmake();
        if (s > best) { best = s; bm = m; if (!ply) { this.rootBest = m; this.rootScore = s; } }
        if (s > a) a = s;
        if (a >= b) {
          if (quiet) { const k = this.kill[ply] ||= [0, 0]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; } const h = (this.b[from(m)] << 7) | to(m); this.hist[h] = Math.min(6e6, this.hist[h] + d * d); }
          break;
        }
      }
      if (!n) return chk ? -MATE + ply : 0;
      if (ply || !this.skip.size) { ttK[ix] = this.hi; ttM[ix] = bm; ttD[ix] = d; ttF[ix] = best >= b ? 2 : best > a0 ? 1 : 3; ttS[ix] = best > 29000 ? best + ply : best < -29000 ? best - ply : best; }
      return best;
    }
    think({ ms = 500, depth = 40, skip = [] } = {}) {
      this.kill = []; this.hist = new Int32Array(2048); this.nodes = 0; this.end = Date.now() + ms; this.skip = new Set(skip);
      const n = this.n; let res = { score: 0, best: 0, depth: 0 };
      if (!this.legal().some(m => !this.skip.has(m))) return res;
      try {
        for (let d = 1; d <= depth; d++) {
          this.canStop = d > 1; this.rootBest = 0;
          const s = this.ab(d, -MATE, MATE, 0, false);
          res = { score: s, best: this.rootBest, depth: d };
          if (Math.abs(s) > MATE - 100 && MATE - Math.abs(s) <= d) break;
          if (d > 1 && Date.now() > this.end - ms * .4) break;
        }
      } catch (e) {
        if (e !== STOP) throw e;
        while (this.n > n) this.unmake();
        if (this.rootBest) { res.best = this.rootBest; res.score = this.rootScore; }
      }
      res.nodes = this.nodes; return res;
    }
    pv(first, max = 8) {
      const out = []; let m = first;
      const seen = new Set();
      while (m && out.length < max && this.legal().includes(m) && !seen.has(this.lo)) {
        seen.add(this.lo); out.push(this.san(m)); this.make(m);
        const ix = this.lo & (TT - 1); m = ttK[ix] === this.hi ? ttM[ix] : 0;
      }
      for (let i = 0; i < out.length; i++) this.unmake();
      return out;
    }
  }

  // Score from White's point of view: {cp} or {mate} (signed)
  const toWhite = (g, s) => { const w = g.side ? -s : s; return Math.abs(s) > 29000 ? { mate: Math.sign(w) * Math.ceil((MATE - Math.abs(s)) / 2), cp: Math.sign(w) * 10000 } : { cp: w }; };

  // Worker requests
  function handle(q, post) {
    const g = new Game(q.start || START);
    for (const u of q.moves || []) g.play(g.find(u));
    if (q.type === 'bot') {
      const L = q.level, leg = g.legal();
      if (Math.random() < (L.random || 0)) return post({ move: g.uci(leg[Math.random() * leg.length | 0]) });
      if (!L.noise) return post({ move: g.uci(g.think({ ms: L.ms, depth: L.depth }).best || leg[0]) });
      // weak levels: score every move at low depth and add human-like error
      let best = -1e9, pick = leg[0];
      for (const m of leg) {
        g.make(m);
        const mate = !g.legal().length && g.check();
        const s = mate ? 1e6 : -g.think({ ms: 400, depth: L.depth }).score + (Math.random() + Math.random() + Math.random() - 1.5) * L.noise;
        g.unmake(); if (s > best) { best = s; pick = m; }
      }
      return post({ move: g.uci(pick) });
    }
    if (q.type === 'eval') {
      const end = g.status();
      if (end) return post({ end: true, cp: end.type === 'mate' ? (end.winner ? -10000 : 10000) : 0, mate: end.type === 'mate' ? 0 : undefined });
      const r = g.think({ ms: q.ms, depth: q.depth });
      return post({ ...toWhite(g, r.score), best: g.uci(r.best), san: g.san(r.best), depth: r.depth, only: g.legal().length === 1 });
    }
    if (q.type === 'lines') {
      const lines = [], skip = [];
      for (let round = 0; round < q.ms.length; round++) {
        lines.length = skip.length = 0;
        for (let i = 0; i < 3; i++) {
          const r = g.think({ ms: q.ms[round], skip }); if (!r.best) break;
          skip.push(r.best); lines.push({ ...toWhite(g, r.score), s: r.score, move: g.uci(r.best), depth: r.depth, pv: g.pv(r.best) });
        }
        lines.sort((a, b) => b.s - a.s);
        post({ lines: lines.slice(), partial: round < q.ms.length - 1 });
      }
    }
  }
  return { Game, START, handle, from, to, promo, flag, cap, name, sq, VAL };
}
if (typeof module !== 'undefined') module.exports = ChessEngine;
