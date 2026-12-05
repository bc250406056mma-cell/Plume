const http = require('http');
function chat(message, model) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ message, model: model || '', history: [], mode: 'chat' });
    const t0 = Date.now();
    const events = [];
    let content = '';
    const req = http.request({ hostname: '127.0.0.1', port: 3001, path: '/api/chat', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } },
      (res) => {
        let buf = '';
        res.on('data', (c) => {
          buf += c;
          const parts = buf.split('\n');
          buf = parts.pop() || '';
          for (const line of parts) {
            if (!line.startsWith('data: ')) continue;
            try {
              const p = JSON.parse(line.slice(6));
              if (p.trying) events.push({ ms: Date.now()-t0, trying: p.trying });
              if (p.error) events.push({ ms: Date.now()-t0, error: p.error });
              if (typeof p.content === 'string') content += p.content;
            } catch {}
          }
        });
        res.on('end', () => resolve({ message, model, ms: Date.now()-t0, len: content.length, events, snip: content.slice(0,200) }));
      });
    req.on('error', reject);
    req.write(data); req.end();
  });
}
(async () => {
  console.log(JSON.stringify(await chat('what is recursion?')));
  console.log(JSON.stringify(await chat('write a hello world in python')));
  console.log(JSON.stringify(await chat('explain closures in js', 'groq/gpt-oss-20b')));
  console.log(JSON.stringify(await chat('what is recursion?', 'groq/groq/compound-mini')));
})();
