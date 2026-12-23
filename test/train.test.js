const T=require('../public/train.js'),E=require('../public/engine.js')(),F=require('../public/games.js')(E,{whys:['resign','pgn'],bots:7});let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const DAY=864e5,NOW=1e12,id=F.idOf,W=E.START,B=W.replace(' w ',' b ');
const game=(when,m,o={})=>({mode:'bot',bot:1,me:'w',start:W,when,moves:Array(m.length).fill('x'),review:{m},...o}),ids=l=>l.map(p=>p.id);

ok('ratings are stored where practice looks for them',[F.KINDS[7],F.KINDS[8]],['mistake','blunder']);
ok('only the user\'s mistakes, white',ids(T.mistakes(game(1,'187861'),id)),['w1:2']);
ok('only the user\'s mistakes, black',ids(T.mistakes(game(1,'187861',{me:'b'}),id)),['w1:1','w1:3']);
ok('game that starts with black to move',ids(T.mistakes(game(1,'8787',{start:B}),id)),['w1:1','w1:3']);
ok('not reviewed yet',T.mistakes(game(1,'88',{review:undefined}),id),[]);
ok('two-player games have no side',T.sideOf(game(1,'8',{mode:'local'})),null);
ok('imported games: the side chosen by the user',[undefined,'b'].map(side=>T.sideOf(game(1,'8',{mode:'pgn',side}))),[null,'b']);

const past=[{mode:'pgn',side:'b',names:['Rossi','marco']},{mode:'pgn',names:['Bianchi','Verdi']}];
ok('side guessed from the name',[['Marco','Neri'],['Neri','MARCO'],['Neri','Bianchi'],['Marco','marco']].map(n=>T.guessSide(past,n)),['w','b',null,null]);

const hist=[game(3,'7'),game(2,'8'),game(1,'8080808')];
ok('new ones: blunders first, latest game first',ids(T.plan(hist,{},id,NOW).now),['w2:0','w1:0','w1:2','w1:4','w1:6','w3:0']);
{const p=T.plan(hist,{'w3:0':{l:1,due:NOW-1},'w1:0':{l:1,due:NOW-5},'w2:0':{l:2,due:NOW+DAY},'w1:2':{out:1},'w1:4':{l:6,due:0}},id,NOW);
 ok('reviews come before new ones, the oldest first',ids(p.now),['w1:0','w3:0','w1:6']);ok('later and learned are counted',[p.later,p.done],[1,1])}

{let t=null;const gaps=[];for(let i=0;i<6;i++){const now=t?t.due:NOW;t=T.grade(t,true,now);gaps.push((t.due-now)/DAY)}
 ok('longer and longer breaks',gaps,[1,3,7,21,60,0]);ok('learned after the last one',T.plan([game(1,'8')],{'w1:0':t},id,NOW).done,1);
 const e=T.grade(null,true,NOW);ok('solving it again too early does not count',T.grade(e,true,NOW+5),e);
 const f=T.grade(t,false,NOW);ok('a mistake starts over, soon',[f.l,f.due-NOW],[0,600000])}
ok('answers of deleted games are dropped',T.prune({'w1:0':{l:1},'w9:0':{l:1}},hist,id),{'w1:0':{l:1}});
ok('backup: the latest answer wins, bad data is dropped',T.merge({'a:1':{l:1,due:5,at:10},'b:1':{l:1,due:5,at:10}},{'a:1':{l:3,due:9,at:20},'b:1':{l:0,due:1,at:5},'c:2':{out:1,at:3,x:'<b>'},'<b>:1':{l:1,due:1,at:1},'d:1':{l:'x',due:1,at:1},'e:1':null}),{'a:1':{l:3,due:9,at:20},'b:1':{l:1,due:5,at:10},'c:2':{out:1,at:3}});
ok('backup without practice',T.merge({'a:1':{l:1,due:1,at:1}},undefined),{'a:1':{l:1,due:1,at:1}});
{const x={mode:'pgn',start:W,when:5,result:{winner:'w',why:'pgn'},moves:['e2e4'],names:['A','B'],elos:[null,null],side:'b'};
 const r=F.restore(F.backup([x],{},{'w5:0':{l:1,due:2,at:3}}),[],{});ok('side and practice are in the backup',[r.hist[0].side,r.train],['b',{'w5:0':{l:1,due:2,at:3}}])}
process.exit(bad?1:0);
