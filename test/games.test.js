const E=require('../public/engine.js')(),F=require('../public/games.js')(E,{whys:['mate','resign','time','stalemate','repetition','pgn','open'],bots:7});let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const fails=(n,f,re)=>{let m='no error';try{f()}catch(e){m=e.message}ok(n,re.test(m)||m)};

// PGN
const pgn=`[Event "Club \\"A\\""]
[White "Rossi, Anna"]
[Black "?"]
[WhiteElo "1850"]
[BlackElo "-"]
[Date "2024.03.09"]
[Result "1-0"]

1. e4 {[%clk 0:05:00] best; by test} e5 2. Nf3 $1 (2. f4 exf4 (2... d5 3. exd5)) 2... Nc6 3. Bb5!? a6 ; comment
4. O-O 1-0`;
const g=F.read(pgn);
ok('PGN moves, without comments and variations',g.moves,['e2e4','e7e5','g1f3','b8c6','f1b5','a7a6','e1g1']);
ok('PGN names, ratings, date',[g.names,g.elos,g.date],[['Rossi, Anna','Black'],[1850,null],'2024.03.09']);
ok('PGN result',g.result,{winner:'w',why:'pgn'});
ok('Windows line endings',F.read(pgn.replace(/\n/g,'\r\n')).moves.length,7);
ok('result without headers',F.read('1. e4 e5 0-1').result,{winner:'b',why:'pgn'});
ok('unfinished game',F.read('1. e4 e5 *').result,{winner:null,why:'open'});
ok('checkmate beats a missing result',F.read('1. f3 e5 2. g4 Qh4#').result,{winner:'b',why:'mate'});
ok('draw by repetition',F.read('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8 1/2-1/2').result,{winner:null,why:'repetition'});
ok('PGN from a position',F.read('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/R7/1K6 w - - 0 1"]\n\n1. Ra3 Kg8 *').moves,['a2a3','h8g8']);
ok('FEN goes to the free board',F.read(E.START),{start:E.START,moves:[]});
fails('illegal move',()=>F.read('1. e4 e4'),/Unrecognized move: e4/);
fails('several games',()=>F.read(pgn+'\n\n'+pgn),/more than one game/);
fails('headers only',()=>F.read('[White "A"]'),/No moves/);

// reviews
const rev={evals:[{cp:20,best:'e2e4',san:'e4',depth:9},{cp:-10000,mate:-1,best:'d8h4',san:'Qh4#'},{end:true,cp:-10000,mate:0}],marks:['best','blunder'],acc:[91.234,null]};
const back=F.unpack(JSON.parse(JSON.stringify(F.pack(rev))),2);
ok('review survives saving',back,{evals:[{cp:20,best:'e2e4',san:'e4'},{cp:-10000,mate:-1,best:'d8h4',san:'Qh4#'},{end:true,cp:-10000}],marks:['best','blunder'],acc:[91.2,null]});
ok('review of another game refused',F.unpack(F.pack(rev),3),null);
{const p=F.pack(rev);p.e[0][3]='<img src=x>';ok('markup in a review refused',F.unpack(p,2),null)}

// backup
const game=(when,o={})=>({mode:'bot',bot:1,me:'w',tc:[300,0],rated:true,start:E.START,when,result:{winner:'w',why:'resign',delta:12,cat:'blitz'},moves:[{uci:'e2e4',clk:[299000,300000]},{uci:'e7e5',clk:[299000,298000]}],...o});
const elo={bullet:800,blitz:800,rapid:800},file=(h,e=elo)=>F.backup(h,e);
{const r=F.restore(file([game(5),game(3)],{...elo,blitz:900}),[],elo);ok('restore into an empty archive',[r.hist,r.added,r.elo.blitz],[[game(5),game(3)],2,900])}
{const r=F.restore(file([game(5),game(3)],{...elo,blitz:900}),[game(9),game(5)],elo);ok('merge without duplicates, newest first',[r.hist.map(x=>x.when),r.added],[[9,5,3],1]);ok('older backup leaves the ratings',r.elo.blitz,800)}
{const p={...F.pack(rev)};const r=F.restore(file([game(5,{review:p})]),[game(5)],elo);ok('a missing review is filled in',r.hist[0].review,p)}
{const r=F.restore(file(Array.from({length:250},(_,i)=>game(i+1))),[],elo);ok('the archive keeps the latest 200',[r.hist.length,r.hist[0].when],[200,250])}
{const ill=[game(1,{moves:[{uci:'e2e5',clk:[1,1]}]}),game(2,{bot:99}),game(3,{result:{winner:'x',why:'mate'}}),game(4,{start:'junk'}),null,game(6)];const r=F.restore(file(ill),[],elo);ok('damaged games are skipped',[r.hist.map(x=>x.when),r.bad],[[6],5])}
{const r=F.restore(file([game(1,{evil:'<b>',gid:'"><b>'})]),[],elo);ok('unknown fields are dropped',r.hist[0],game(1))}
{const x={...g,when:7,bot:null,me:'w',tc:null,rated:false};const r=F.restore(file([x]),[],elo).hist[0];ok('imported games survive a backup',[r.moves,r.names,r.elos,r.date,r.result],[x.moves,x.names,x.elos,x.date,x.result])}
fails('not JSON',()=>F.restore('hello',[],elo),/not an Open Chess backup/);
fails('another file',()=>F.restore('{"a":1}',[],elo),/not an Open Chess backup/);
fails('newer format',()=>F.restore('{"app":"openchess","version":2,"hist":[]}',[],elo),/newer version/);
process.exit(bad?1:0);
