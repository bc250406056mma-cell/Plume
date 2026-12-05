const http = require('http');

function chat(message, model) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify({ message, model: model || '', history: [], mode: 'chat' });
    const t0 = Date.now();
    let firstContentMs = null;
    let content = '';
    let trying = '';
    const req = http.request({
      hostname: 'localhost', port: 3001, path: '/api/chat', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, (res) => {
      let buf = '';
      res.on('data', (c) => {
        buf += c;
        if (firstContentMs === null) {
          for (const line of buf.split('\n')) {
            if (!line.startsWith('data: ')) continue;
            try {
              const p = JSON.parse(line.slice(6));
              if (p.trying) trying = p.trying;
              if (typeof p.content === 'string' && p.content) {
                firstContentMs = Date.now() - t0;
                break;
              }
            } catch {}
          }
        } else {
          for (const line of buf.split('\n')) {
            if (!line.startsWith('data: ')) continue;
            try {
              const p = JSON.parse(line.slice(6));
              if (p.trying) trying = p.trying;
            } catch {}
          }
        }
      });
      res.on('end', () => {
        for (const line of buf.split('\n')) {
          if (!line.startsWith('data: ')) continue;
          try {
            const p = JSON.parse(line.slice(6));
            if (typeof p.content === 'string') content += p.content;
            if (p.trying) trying = p.trying;
          } catch {}
        }
        resolve({
          message,
          ttftMs: firstContentMs,
          totalMs: Date.now() - t0,
          len: content.length,
          trying,
          snippet: content.slice(0, 90).replace(/\n/g, ' '),
        });
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

(async () => {
  // warm
  await chat('hi');
  const msgs = [
    ['hi', ''],
    ['hello', ''],
    ['what is recursion?', ''],
    ['write a hello world in python', ''],
    ['hi', 'groq/openai/gpt-oss-20b'],
    ['explain closures in js', 'groq/openai/gpt-oss-20b'],
  ];
  for (const [m, mod] of msgs) {
    try {
      const r = await chat(m, mod);
      console.log(JSON.stringify(r));
    } catch (e) {
      console.log(JSON.stringify({ message: m, model: mod, error: e.message }));
    }
  }
})();
