/* Opponents, time controls, themes and openings */
const BOTS = [
  { name: 'Nino', elo: 400, hue: '#e9a23b', text: 'Learned yesterday. Leaves pieces hanging.', level: { depth: 1, noise: 260, random: .25 } },
  { name: 'Bea', elo: 700, hue: '#d96c8a', text: 'Sees captures, misses traps.', level: { depth: 1, noise: 150, random: .1 } },
  { name: 'Tullio', elo: 1000, hue: '#6aa36f', text: 'Plays at the club on Thursdays.', level: { depth: 2, noise: 90, random: .03 } },
  { name: 'Irma', elo: 1300, hue: '#5f8fd0', text: 'Solid, punishes slips.', level: { depth: 3, noise: 55 } },
  { name: 'Corrado', elo: 1600, hue: '#9b78c9', text: 'Tactical, thinks a few moves ahead.', level: { depth: 4, ms: 900 } },
  { name: 'Vera', elo: 1900, hue: '#c9574b', text: 'Gives almost nothing away.', level: { depth: 7, ms: 1200 } },
  { name: 'Black Rook', elo: 2200, hue: '#444b57', text: 'The engine at full strength.', level: { depth: 40, ms: 1800 } }
];
const TIMES = [
  ['1 min', 60, 0], ['1 | 1', 60, 1], ['2 | 1', 120, 1],
  ['3 min', 180, 0], ['3 | 2', 180, 2], ['5 min', 300, 0],
  ['10 min', 600, 0], ['15 | 10', 900, 10], ['30 min', 1800, 0]
];
const THEMES = { sea: ['Sea', '#e9eef0', '#5d8ca3'], wood: ['Wood', '#ecd5b0', '#ad7a4e'], meadow: ['Meadow', '#edefd6', '#73945a'], berry: ['Berry', '#efe3ea', '#96658a'] };
const OPENINGS = `King's Pawn Opening|e4
Queen's Pawn Opening|d4
English Opening|c4
Réti Opening|Nf3
Bird Opening|f4
Larsen Opening|b3
Open Game|e4 e5
Sicilian Defense|e4 c5
French Defense|e4 e6
Caro-Kann Defense|e4 c6
Scandinavian Defense|e4 d5
Pirc Defense|e4 d6
Modern Defense|e4 g6
Alekhine Defense|e4 Nf6
King's Knight Opening|e4 e5 Nf3
Philidor Defense|e4 e5 Nf3 d6
Petrov Defense|e4 e5 Nf3 Nf6
Petrov Defense, Classical Attack|e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5
Three Knights Opening|e4 e5 Nf3 Nc6 Nc3
Four Knights Game|e4 e5 Nf3 Nc6 Nc3 Nf6
Italian Game|e4 e5 Nf3 Nc6 Bc4
Italian Game, Giuoco Piano|e4 e5 Nf3 Nc6 Bc4 Bc5
Giuoco Pianissimo|e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6
Giuoco Piano, Classical Variation|e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+
Evans Gambit|e4 e5 Nf3 Nc6 Bc4 Bc5 b4
Two Knights Defense|e4 e5 Nf3 Nc6 Bc4 Nf6
Two Knights Defense, Fried Liver Attack|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7
Two Knights Defense, Main Line|e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5
Scotch Game|e4 e5 Nf3 Nc6 d4 exd4 Nxd4
Scotch Game, Classical Variation|e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5
Ruy López|e4 e5 Nf3 Nc6 Bb5
Ruy López, Morphy Defense|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O
Ruy López, Closed Defense|e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O
Ruy López, Exchange Variation|e4 e5 Nf3 Nc6 Bb5 a6 Bxc6
Ruy López, Berlin Defense|e4 e5 Nf3 Nc6 Bb5 Nf6
Vienna Game|e4 e5 Nc3
King's Gambit|e4 e5 f4
King's Gambit Accepted|e4 e5 f4 exf4
Center Game|e4 e5 d4 exd4 Qxd4
Bishop's Opening|e4 e5 Bc4
Open Sicilian|e4 c5 Nf3 d6 d4 cxd4 Nxd4
Sicilian Defense, Najdorf Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6
Sicilian Defense, Dragon Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6
Sicilian Defense, Classical Variation|e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6
Sicilian Defense, Sveshnikov Variation|e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5
Sicilian Defense, Taimanov Variation|e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6
Sicilian Defense, Alapin Variation|e4 c5 c3
Closed Sicilian|e4 c5 Nc3
Smith-Morra Gambit|e4 c5 d4 cxd4 c3
French Defense, Advance Variation|e4 e6 d4 d5 e5 c5 c3 Nc6
French Defense, Exchange Variation|e4 e6 d4 d5 exd5 exd5
French Defense, Tarrasch Variation|e4 e6 d4 d5 Nd2
French Defense, Winawer Variation|e4 e6 d4 d5 Nc3 Bb4
French Defense, Classical Variation|e4 e6 d4 d5 Nc3 Nf6
Caro-Kann Defense, Advance Variation|e4 c6 d4 d5 e5 Bf5
Caro-Kann Defense, Classical Variation|e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5
Caro-Kann Defense, Exchange Variation|e4 c6 d4 d5 exd5 cxd5
Scandinavian Defense, Main Line|e4 d5 exd5 Qxd5 Nc3 Qa5
Pirc Defense, Classical Variation|e4 d6 d4 Nf6 Nc3 g6 Nf3
Closed Game|d4 d5
Queen's Gambit|d4 d5 c4
Queen's Gambit Accepted|d4 d5 c4 dxc4
Queen's Gambit Declined|d4 d5 c4 e6 Nc3 Nf6
Queen's Gambit Declined, Exchange Variation|d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5
Slav Defense|d4 d5 c4 c6 Nf3 Nf6
Semi-Slav Defense|d4 d5 c4 c6 Nf3 Nf6 Nc3 e6
London System|d4 d5 Bf4
London System|d4 d5 Nf3 Nf6 Bf4
London System|d4 Nf6 Bf4
Colle System|d4 d5 Nf3 Nf6 e3
Indian Defense|d4 Nf6
Nimzo-Indian Defense|d4 Nf6 c4 e6 Nc3 Bb4
Queen's Indian Defense|d4 Nf6 c4 e6 Nf3 b6
Catalan Opening|d4 Nf6 c4 e6 g3 d5
King's Indian Defense|d4 Nf6 c4 g6 Nc3 Bg7
King's Indian Defense, Classical Variation|d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O
Grünfeld Defense|d4 Nf6 c4 g6 Nc3 d5
Benoni Defense|d4 Nf6 c4 c5 d5
Benko Gambit|d4 Nf6 c4 c5 d5 b5
Budapest Gambit|d4 Nf6 c4 e5
Dutch Defense|d4 f5
English Opening, Symmetrical Variation|c4 c5
English Opening, Reversed Sicilian|c4 e5 Nc3 Nf6`.split('\n').map(l => { const [n, m] = l.split('|'); return { name: n, moves: m.split(' ') }; });
if (typeof module !== 'undefined') module.exports = { BOTS, OPENINGS };
