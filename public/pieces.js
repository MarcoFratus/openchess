/* Hand-drawn pieces: a silhouette, a shadow on the right, a few inner lines */
const PIECES = (() => {
  const base = 'M25 75 H75 Q82 77 82 84 V88 Q82 91 79 91 H21 Q18 91 18 88 V84 Q18 77 25 75z';
  const shape = {
    P: ['M42 50 C42 62 35 68 29 76 H71 C65 68 58 62 58 50z', 'M36 44 h28 q3 0 3 4 t-3 4 h-28 q-3 0-3-4 t3-4z', 'M50 16 a15 15 0 1 1-.01 0z'],
    N: ['M38 21 L36 9 L47 16 C67 17 79 36 78 60 C78 67 77 72 76 76 H31 C31 62 45 58 48 45 C43 50 38 51 34 53 C32 58 27 61 23 58 C17 56 15 51 18 45 C22 38 26 34 28 28 C30 24 34 22 38 21z'],
    B: ['M42 60 C42 68 36 71 30 76 H70 C64 71 58 68 58 60z', 'M50 17 C65 28 70 39 67 48 C66 53 62 56 57 57 H43 C38 56 34 53 33 48 C30 39 35 28 50 17z', 'M36 55 h28 q3 0 3 3.500 t-3 3.500 h-28 q-3 0-3-3.500 t3-3.500z', 'M50 7 a5.500 5.500 0 1 1-.01 0z'],
    R: ['M35 44 H65 L70 76 H30z', 'M25 17 H37 V25 H44 V17 H56 V25 H63 V17 H75 V38 L67 46 H33 L25 38z'],
    Q: ['M25 60 C31 65 31 70 27 76 H73 C69 70 69 65 75 60z', 'M25 62 L14 30 L32 46 L33 21 L45 42 L50 16 L55 42 L67 21 L68 46 L86 30 L75 62 Q50 55 25 62z', 'M14 23 a4.500 4.500 0 1 1-.01 0z', 'M33 13 a4.500 4.500 0 1 1-.01 0z', 'M50 8 a4.500 4.500 0 1 1-.01 0z', 'M67 13 a4.500 4.500 0 1 1-.01 0z', 'M86 23 a4.500 4.500 0 1 1-.01 0z'],
    K: ['M46 6 h8 v7 h7 v8 h-7 v12 h-8 v-12 h-7 v-8 h7z', 'M50 40 C57 25 85 27 85 46 C85 57 76 62 73 70 V76 H27 V70 C24 62 15 57 15 46 C15 27 43 25 50 40z']
  };
  const detail = {
    P: '', R: 'M34 46 H66', B: 'M50 29 V45 M43 36 H57', Q: 'M29 68 Q50 62 71 68', K: 'M50 41 V62 M28 68 Q50 62 72 68',
    N: 'M54 25 C66 32 71 46 70 64'
  };
  const out = {};
  for (const c of 'wb') for (const t of 'PNBRQK') {
    const [fill, shade, line, ink] = c === 'w' ? ['#fffdf6', '#d9d5c6', '#2b2f33', '#2b2f33'] : ['#454b52', '#2b3036', '#14171a', '#c9ced2'];
    const ps = [base, ...shape[t]].map(d => `<path d="${d}"/>`).join('');
    const eye = t === 'N' ? `<circle cx="38" cy="32" r="3" fill="${ink}"/><circle cx="23.500" cy="50" r="1.800" fill="${ink}"/>` : '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><clipPath id="c">${ps}</clipPath></defs><g fill="${fill}" stroke="${line}" stroke-width="7" stroke-linejoin="round">${ps}</g><g fill="${fill}">${ps}</g><g clip-path="url(#c)"><path d="M58 0 C64 40 58 70 66 100 H100 V0z" fill="${shade}"/></g><path d="M25 75 H75" stroke="${ink}" stroke-width="2.500" opacity=".7"/><path d="${detail[t]}" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>${eye}</svg>`;
    out[c + t] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  return out;
})();
