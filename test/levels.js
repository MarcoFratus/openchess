// Matches between neighboring levels, played in parallel: node test/levels.js [index] [games]
// Thinking times are cut to a quarter for everyone, so the ratios stay true.
const {Worker,isMainThread,workerData,parentPort}=require('worker_threads');
const E=require('../public/engine.js')(),L=require('../public/data.js').BOTS;
if(isMainThread){
  const only=process.argv[2]?[+process.argv[2]]:L.slice(1).map((_,i)=>i+1),n=+(process.argv[3]||6),jobs=[];
  for(const i of only)for(let k=0;k<n;k++)jobs.push({i,k});
  const res={},cores=Math.max(1,Math.min(6,require('os').cpus().length>>1));
  const next=()=>{const j=jobs.shift();if(!j)return;new Worker(__filename,{workerData:j}).on('message',p=>{(res[j.i]??=[]).push(p);if(res[j.i].length===n)console.log(L[j.i].name,'vs',L[j.i-1].name,res[j.i].reduce((a,b)=>a+b)+'/'+n);next()})};
  for(let c=0;c<cores;c++)next();
}else{
  const {i,k}=workerData,side=k%2,P=side?[L[i-1],L[i]]:[L[i],L[i-1]],g=new E.Game(),mv=[];
  const op=['e2e4 e7e5','d2d4 d7d5','c2c4 e7e5','e2e4 c7c5','d2d4 g8f6','g1f3 d7d5'][(k>>1)%6].split(' ');
  for(const u of op){g.play(g.find(u));mv.push(u)}
  while(!g.status()&&mv.length<120){let u;const l=P[g.side].level;E.handle({type:'bot',moves:mv,level:{...l,ms:(l.ms||400)/4}},x=>u=x.move);g.play(g.find(u));mv.push(u)}
  const s=g.status();let w=.5;if(s)w=s.type==='mate'?(s.winner?0:1):.5;else{const e=(g.side?-1:1)*g.think({ms:200}).score;w=e>200?1:e<-200?0:.5}
  parentPort.postMessage(side?1-w:w);
}
