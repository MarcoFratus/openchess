const E=require('../public/engine.js')(),{Game}=E;let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const perft=(g,d)=>{if(!d)return 1;let n=0;for(const m of g.gen(false))if(g.make(m)){n+=perft(g,d-1);g.unmake()}return n};
for(const [f,d,n] of [[E.START,4,197281],[E.START,5,4865609],
 ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',4,4085603],
 ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',5,674624],
 ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',4,422333],
 ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',4,2103487]]){
 const g=new Game(f),h=[g.lo,g.hi,g.mg,g.eg];ok('perft '+d+' '+f.slice(0,20),perft(g,d),n);ok(' state restored',[g.lo,g.hi,g.mg,g.eg],h)}
const line=(s,f)=>{const g=new Game(f);for(const x of s.split(' ')){const m=g.parse(x);if(!m)throw Error('illegal '+x);g.play(m)}return g};
ok('fool\'s mate',line('f3 e5 g4 Qh4').status(),{type:'mate',winner:1});
ok('threefold repetition',line('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').status(),{type:'repetition'});
ok('twofold is not enough',line('Nf3 Nf6 Ng1 Ng8').status(),null);
ok('stalemate',new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status(),{type:'stalemate'});
ok('KN-K',new Game('7k/8/6K1/8/8/8/8/N7 b - - 0 1').status(),{type:'material'});
ok('KP-K plays on',new Game('7k/8/8/8/8/8/P7/K7 b - - 0 1').status(),null);
ok('50-move draw',line('Ra3 Kg8','7k/8/8/8/8/8/R7/1K6 w - - 98 80').status(),{type:'fifty'});
ok('ambiguous SAN',new Game('8/6k1/8/8/8/8/K7/R6R w - - 0 1').san(new Game('8/6k1/8/8/8/8/K7/R6R w - - 0 1').find('a1d1')),'Rad1');
ok('promotion',new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1').legal().filter(E.promo).length,4);
ok('FEN round trip',new Game('r3k2r/8/8/8/8/8/8/R3K2R b Kq - 3 9').fen(),'r3k2r/8/8/8/8/8/8/R3K2R b Kq - 3 9');
for(const f of ['x','8/8/8/8/8/8/8/8 w - - 0 1'])try{new Game(f);ok('FEN rejected',false)}catch(e){ok('FEN rejected',true)}
for(const [f,u] of [['6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1','d1d8'],['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4','h5f7']]){const g=new Game(f);const r=g.think({ms:500});ok('mate in 1 '+r.score,g.uci(r.best),u)}
{const g=new Game('8/8/8/3k4/8/8/8/KQ6 w - - 0 1');let n=0;while(!g.status()&&n++<60)g.play(g.think({ms:60}).best);ok('KQ-K won in '+n,g.status().type,'mate')}
{const g=new Game();const r=g.think({ms:1500});console.log('start',g.uci(r.best),'depth',r.depth,'nodes',r.nodes)}
const m=[];let a;E.handle({type:'lines',ms:[100,200],moves:['e2e4']},x=>m.push(x));ok('lines',m.at(-1).lines.length,3);console.log(m.at(-1).lines.map(l=>l.cp+' '+l.pv.join(' ')));

for(const o of require('../public/data.js').OPENINGS){const g=new Game();for(const x of o.moves){const m=g.parse(x);if(!m||g.san(m)!==x){ok('opening '+o.name+' '+x,false);break}g.play(m)}}
process.exit(bad?1:0);
