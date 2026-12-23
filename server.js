/* Local server for Open Chess. No dependencies: node server.js [port]
   Serves the game files and relays the moves. Everything stays in memory. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = +(process.argv[2] || 8080), HOST = process.env.HOST || '0.0.0.0', DIR = path.join(__dirname, 'public');
const FILES = { 'index.html': 'text/html', 'style.css': 'text/css', 'engine.js': 'text/javascript', 'data.js': 'text/javascript', 'pieces.js': 'text/javascript', 'shared.js': 'text/javascript', 'games.js': 'text/javascript', 'online.js': 'text/javascript', 'train.js': 'text/javascript', 'mqtt.min.js': 'text/javascript', 'app.js': 'text/javascript' };
const rooms = new Map(); // id -> { v, h, g: Map, on: Map, wait: Set, t }
const room = id => { let r = rooms.get(id); if (!r) { if (rooms.size >= 500) return null; rooms.set(id, r = { v: 0, h: null, g: new Map(), on: new Map(), wait: new Set() }); } r.t = Date.now(); return r; };
setInterval(() => { for (const [id, r] of rooms) if (Date.now() - r.t > 1728e5) rooms.delete(id); }, 36e5).unref();
const bump = r => { r.v++; [...r.wait].forEach(f => f()); };
// whoever is polling is connected; 5 seconds without a new request and they are gone
function present(r, k, res) {
  let p = r.on.get(k); if (!p) { r.on.set(k, p = { n: 0 }); bump(r); }
  p.n++; clearTimeout(p.t); res.on('close', () => { if (!--p.n) p.t = setTimeout(() => { r.on.delete(k); bump(r); }, 5000).unref(); });
}
const send = (res, code, body = '', type = 'text/plain') => { res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' }); res.end(body); };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'), m = /^\/r\/([\w-]{43})\/(h|[gw]\/[\w-]{12})$/.exec(url.pathname);
  if (m) {
    const r = room(m[1]); if (!r) return send(res, 503);
    if (req.method === 'POST') { // a player's full state
      if (m[2][0] === 'w') return send(res, 405);
      let b = ''; req.setEncoding('utf8');
      req.on('data', c => { b += c; if (b.length > 2e5) req.destroy(); }).on('end', () => {
        if (m[2] === 'h') r.h = b; else { if (!r.g.has(m[2]) && r.g.size >= 20) return send(res, 503); r.g.set(m[2], b); }
        send(res, 204); bump(r);
      }); return;
    }
    // long polling: the link's creator receives the guests, a guest receives the creator, a spectator (w) everyone
    if (!r.on.has(m[2]) && r.on.size >= 60) return send(res, 503);
    present(r, m[2], res); const all = () => [...(m[2] !== 'h' && r.h ? [r.h] : []), ...(m[2][0] !== 'g' ? r.g.values() : [])];
    const reply = () => { clearTimeout(t); r.wait.delete(reply); if (!res.writableEnded) send(res, 200, JSON.stringify({ v: r.v, here: [...r.on.keys()], msgs: all() }), 'application/json'); };
    const t = setTimeout(reply, 25000); res.on('close', () => { clearTimeout(t); r.wait.delete(reply); });
    return +url.searchParams.get('v') !== r.v ? reply() : r.wait.add(reply);
  }
  const f = url.pathname.slice(1) || 'index.html'; if (!Object.hasOwn(FILES, f)) return send(res, 404);
  fs.readFile(path.join(DIR, f), 'utf8', (e, d) => e ? send(res, 500) : send(res, 200, f === 'index.html' ? d.replace('<script src="engine.js">', '<script>window.LOCAL_RELAY=true</script>\n$&') : d, FILES[f]));
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is in use. Try: node server.js ${PORT + 1}` : e.message); process.exit(1); });
server.listen(PORT, HOST, () => {
  console.log(`\nOpen Chess is running. Press Ctrl+C to stop it.\n\n  On this computer:  http://localhost:${PORT}`);
  if (HOST === '0.0.0.0') for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log(`  On your network:   http://${l.address}:${PORT}`);
  console.log('\nCreate the game link from the address the other person can reach, not from localhost.\n');
});
