const O=require('../public/online.js');let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const st=(end,o={})=>({...O.flow(),end,tries:O.CLAIMS.includes(end)?1:0,m:Array(o.moves??4),...o});

// endings
ok('the opponent cannot claim a win on time',O.counts(st('claim'),st(null),false,8),false);
ok('own claim counts until it is turned down',[0,1].map(deny=>O.counts(st('claim'),st(null,{deny}),true,8)),[true,false]);
ok('a second claim counts again',O.counts(st('left',{tries:2}),st(null,{deny:1}),true,8));
ok('resigning and conceding count',['resign','flag','gone'].map(e=>O.counts(st(e),st(null),false,8)),[true,true,true]);
ok('agreed needs an offer',[-1,4].map(offer=>O.counts(st('agreed'),st(null,{offer}),false,8)),[false,true]);
ok('abort only before both have moved',[1,2].map(n=>O.counts(st('abort'),st(null),false,n)),[true,false]);
ok('an abort that crossed a move counts',O.counts(st('abort',{at:1}),st(null),false,2));
ok('a late abort does not',O.counts(st('abort',{at:1}),st(null),false,12),false);

// answering a claim: true concede, false turn down, null nothing to do
const ans=(t,m,over,clk,gap)=>O.answer(st(t.end,t),st(m.end||null,m),over,clk,gap);
ok('false claim on time turned down',ans({end:'claim'},{},false,600000,0),false);
ok('claim conceded with the clock at zero',ans({end:'claim'},{},false,0,0));
ok('claim conceded after being cut off for longer than the clock',ans({end:'claim'},{},false,3000,12000));
ok('short cut turned down',ans({end:'claim'},{},false,60000,12000),false);
ok('claim on time while my clock was not running',ans({end:'claim'},{},false,null,1e6),false);
ok('claim after an absence conceded',ans({end:'left'},{},false,null,70000));
ok('claim of absence while present turned down',ans({end:'left'},{},false,null,0),false);
ok('already answered',ans({end:'claim'},{deny:1},false,0,0),null);
ok('already conceded',ans({end:'claim'},{end:'flag'},true,0,0),null);
ok('a game that ended otherwise is not conceded',ans({end:'claim'},{},true,0,1e6),false);
{ // both lost sight of each other and both claimed
 const a=st('left'),b=st('left');a.deny+=O.answer(b,a,true,null,70000)===false?1:0;b.deny+=O.answer(a,b,true,null,70000)===false?1:0;
 ok('two crossed claims cancel out',[O.denied(a,b),O.denied(b,a)],[true,true])}
ok('unexpected data is dropped',O.flow({m:[{u:'e2e4',c:-5},{u:'<b>'},null],end:'win',tries:-1,at:'x',deny:1.5}),{m:[{u:'e2e4',c:0}],offer:-1,end:null,at:null,tries:0,deny:0,left:null});
ok('clock from others',[[300,2],[1],'x',[NaN,0]].map(O.clock),[[300,2],null,null,null]);

// presence
let t=0;const P=O.presence(()=>t);
ok('never seen is not away',P.away('h'),0);
P.set('h',0,'a',true);P.set('h',1,'a',true);t=100;P.drop(0);ok('one broker is enough',P.away('h'),0);
P.drop(1);t=5100;ok('gone from both',P.away('h'),5000);
P.set('h',0,'b',true);ok('back',P.away('h'),0);P.set('h',0,'a',false);ok('late goodbye of the old connection ignored',P.away('h'),0);
P.set('h',0,'b',false);t=9000;P.fresh();t=9500;ok('my own absence is not charged to others',P.away('h'),500);
P.set('gone',0,'z',false);t=9700;ok('a goodbye found on arrival counts from now',P.away('gone'),200);
P.set('w1',0,'c',true);P.set('w2',0,'d',true);ok('spectators',P.others(['h','w2']),1);
{const Q=O.presence(()=>t);Q.list(0,['h','x'],['h']);Q.list(0,['x'],['h']);t+=50;ok('list from the local server',[Q.away('h'),Q.away('x')],[50,0])}
process.exit(bad?1:0);
