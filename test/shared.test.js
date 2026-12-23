const {openStore,endCounts}=require('../public/shared.js');let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const disk=(o={})=>({o,getItem:k=>o[k]??null,setItem:(k,v)=>{o[k]=v}}),saved=d=>JSON.parse(d.o.k);
const tab=d=>{const D={set:{theme:'sea',sound:true},setup:{bot:1},elo:{blitz:800},hist:[],cur:null,net:null};return{D,...openStore(d,'k',D,['set','elo','hist'],'old')}};

{const d=disk(),a=tab(d),b=tab(d);b.D.hist.unshift({gid:1});b.D.elo.blitz=816;b.D.net={secret:'x'};b.save();a.save();
 ok('an idle tab keeps the other tab\'s archive',saved(d).hist,[{gid:1}]);ok('... and rating',saved(d).elo.blitz,816);ok('... and online game',saved(d).net,{secret:'x'});
 ok('the idle tab sees the new archive',a.D.hist.length,1);ok('... but does not take over the game',a.D.net,null);
 ok('nothing new to take over',a.pull(),false);a.D.hist.unshift({gid:2});a.D.elo.blitz+=10;a.save();b.save();ok('games from both tabs are kept',saved(d).hist.map(x=>x.gid),[2,1]);ok('rating changes add up',saved(d).elo.blitz,826);
 b.D.net.s=5;b.save();ok('changes inside a field are saved',saved(d).net.s,5);b.D.net=null;b.save();ok('leaving a game clears it',saved(d).net,null)}
{const d=disk(),a=tab(d);a.D.cur={when:1};a.save();const b=tab(d);ok('a new tab reads the saved game',b.release('cur'),{when:1});b.save();ok('releasing it leaves it saved',saved(d).cur,{when:1});
 b.reclaim('cur',{when:1});b.D.cur=null;b.save();ok('a resumed game that ends at once is cleared',saved(d).cur,null)}
{const d=disk({k:'{"set":{"sound":false}}'}),a=tab(d);ok('missing settings get defaults',a.D.set,{theme:'sea',sound:false})}
{const d=disk({old:'{"elo":{"blitz":900}}'}),a=tab(d);a.save();ok('data under the old key is migrated',saved(d).elo.blitz,900)}
{const d=disk({k:'broken'}),a=tab(d);a.save();ok('unreadable data falls back to defaults',saved(d).elo.blitz,800)}

const p=(end,n=4,offer=-1)=>({end,offer,m:Array(n)});
ok('the opponent cannot claim a win on time',endCounts(p('claim'),p(null),false,8),false);
ok('own claim counts',endCounts(p('claim'),p(null),true,8));
ok('resigning counts',endCounts(p('resign'),p(null),false,8));
ok('own flag counts',endCounts(p('flag'),p(null),false,8));
ok('agreed needs an offer',endCounts(p('agreed'),p(null),false,8),false);
ok('agreed after an offer',endCounts(p('agreed'),p(null,4,4),false,8));
ok('abort only before both have moved',[1,2].map(n=>endCounts(p('abort'),p(null),false,n)),[true,false]);
process.exit(bad?1:0);
