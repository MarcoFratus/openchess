// starts server.js on a free port and plays the part of the browsers
const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),net=require('net');let bad=0;
const ok=(n,a,b=true)=>{const p=JSON.stringify(a)===JSON.stringify(b);if(!p)bad++;console.log(p?'ok  ':'FAIL',n,p?'':`got ${JSON.stringify(a)} expected ${JSON.stringify(b)}`)};
const wait=ms=>new Promise(r=>setTimeout(r,ms)),root=path.join(__dirname,'..');
const freePort=()=>new Promise(r=>{const s=net.createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p))})});
(async()=>{
 const port=await freePort(),srv=spawn(process.execPath,[path.join(root,'server.js'),port],{env:{...process.env,HOST:'127.0.0.1'},stdio:'ignore'}),base=`http://127.0.0.1:${port}/`;
 try{
  for(let i=0;i<50;i++)try{await fetch(base);break}catch{await wait(100)}
  const html=await (await fetch(base)).text(),files=[...html.matchAll(/(?:src|href)="([\w.]+)"/g)].map(m=>m[1]).concat('mqtt.min.js');
  const codes=await Promise.all(files.map(async f=>(await fetch(base+f)).status));
  ok('every file of the page is served',files.filter((_,i)=>codes[i]!==200),[]);
  ok('other files are not',(await fetch(base+'server.js')).status,404);
  const S='s'.repeat(43),G='g/'+'a'.repeat(12),W='w/'+'b'.repeat(12),url=(r,v)=>`${base}r/${S}/${r}`+(v===undefined?'':'?v='+v);
  const poll=async(r,v,signal)=>(await fetch(url(r,v),{signal})).json(),post=async(r,body)=>(await fetch(url(r),{method:'POST',body})).status;
  await post('h','HOST');await post(G,'GUEST');
  ok('guest receives the host',(await poll(G,-1)).msgs,['HOST']);
  ok('host receives the guest',(await poll('h',-1)).msgs,['GUEST']);
  const w=await poll(W,-1);ok('spectator receives both',w.msgs,['HOST','GUEST']);ok('who is here',w.here.sort(),[G,'h',W].sort());
  ok('spectators cannot publish',await post(W,'X'),405);
  let v=w.v;const pending=poll('h',v);await wait(50);await post(G,'GUEST2');const p=await pending;ok('a waiting request gets the new move',p.msgs,['GUEST2']);
  // the host keeps asking, the guest and the spectator have gone
  const t0=Date.now();let last=p;while(last.here.length>1&&Date.now()-t0<9000)last=await poll('h',last.v);
  ok('whoever leaves disappears within seconds',last.here,['h']);
 }catch(e){ok('no errors: '+e.message,false)}finally{srv.kill()}
 process.exit(bad?1:0);
})();
