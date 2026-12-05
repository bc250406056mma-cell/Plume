const http = require('http');

function chat(message) {
  return new Promise((resolve) => {
    const data = JSON.stringify({ message, model: '', history: [], mode: 'chat' });
    const req = http.request({ hostname: 'localhost', port: 3001, path: '/api/chat', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, (res) => {
      let buf = '';
      res.on('data', (c) => buf += c);
      res.on('end', () => {
        let content = '';
        let trying = '';
        for (const line of buf.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          try {
            const p = JSON.parse(line.slice(6));
            if (typeof p.content === 'string') content += p.content;
            if (p.trying) trying = p.trying;
          } catch {}
        }
        const lower = content.toLowerCase();
        const refusal = /i['']?m sorry,?\s*(but\s*)?i\s*(can['']?t|cannot)|i\s*(can['']?t|cannot)\s*help with that|unable to assist|i must decline|fallback-helper|I will answer directly\./i.test(content);
        resolve({ message, len: content.length, refusal, trying, snippet: content.slice(0, 180).replace(/\n/g, ' ') });
      });
    });
    req.on('error', (e) => resolve({ message, error: e.message }));
    req.write(data);
    req.end();
  });
}

(async () => {
  const msgs = ['hi', 'hello', 'write hello world python', 'what is a function?', 'i cant help'];
  for (const m of msgs) {
    const r = await chat(m);
    if (r.error) console.log(`FAIL ${JSON.stringify(m)} => ${r.error}`);
    else console.log(`${r.refusal ? 'REFUSAL!' : 'PASS'} len=${r.len} trying=${r.trying} | ${r.snippet}`);
  }
})();
