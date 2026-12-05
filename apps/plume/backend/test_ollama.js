const http = require('http');
const models = [
  'ollama-cloud/gpt-oss:120b',
  'ollama-cloud/deepseek-v4-flash',
  'ollama-cloud/deepseek-v4-pro',
  'ollama-cloud/glm-5.3',
  'ollama-cloud/kimi-k3',
  'ollama-cloud/minimax-m3',
  'ollama-cloud/nemotron-3-ultra',
  'ollama-cloud/qwen3.5:397b',
  'groq/openai/gpt-oss-120b',
  'groq/openai/gpt-oss-20b',
];

let i = 0;
const results = [];

function test() {
  if (i >= models.length) {
    console.log('\n=== RESULTS ===');
    results.forEach(r => console.log(r));
    const ok = results.filter(r => r.includes('OK')).length;
    const fail = results.filter(r => !r.includes('OK')).length;
    console.log('\nTotal: ' + ok + ' working, ' + fail + ' failed out of ' + models.length);
    process.exit(0);
    return;
  }

  const m = models[i++];
  const data = JSON.stringify({ message: 'Say OK', model: m, history: [], mode: 'chat' });

  const req = http.request({
    hostname: 'localhost',
    port: 3001,
    path: '/api/chat',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
  }, res => {
    let body = '';
    const t = setTimeout(() => {
      results.push(m + ': TIMEOUT');
      test();
    }, 20000);
    res.on('data', c => { body += c.toString(); });
    res.on('end', () => {
      clearTimeout(t);
      if (body.includes('"error"')) {
        const errMsg = body.match(/"error":"([^"]+)"/);
        results.push(m + ': FAIL - ' + (errMsg ? errMsg[1] : 'unknown'));
      } else if (body.includes('"content"')) {
        results.push(m + ': OK');
      } else {
        results.push(m + ': NO RESPONSE - ' + body.slice(0, 100));
      }
      test();
    });
  });

  req.on('error', (e) => {
    results.push(m + ': ERROR - ' + e.message);
    test();
  });

  req.write(data);
  req.end();
}

test();
