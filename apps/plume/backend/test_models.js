const http = require('http');
const models = [
  'groq/qwen/qwen3.8-27b',
  'groq/openai/gpt-oss-120b',
  'groq/openai/gpt-oss-20b',
  'nvidia/nemotron-3.5-lightning:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
  'qwen/qwen3.8-27b:free',
  'cohere/north-mini-code:free',
  'inclusionai/ling-3.0-flash-fin:free',
  'inclusionai/ling-3.0-flash-sante:free',
  'poolside/laguna-s-2.1:free',
  'poolside/laguna-xs-2.1:free',
  'nex-agi/nex-n2.5-mini:free',
  'z-ai/glm-5.2:free',
];

let i = 0;
const results = [];

function test() {
  if (i >= models.length) {
    console.log('\n=== RESULTS ===');
    results.forEach(r => console.log(r));
    const ok = results.filter(r => r.includes('OK')).length;
    const fail = results.filter(r => !r.includes('OK')).length;
    console.log(`\nTotal: ${ok} working, ${fail} failed out of ${models.length}`);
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
      results.push(`${m}: TIMEOUT`);
      test();
    }, 15000);
    res.on('data', c => { body += c.toString(); });
    res.on('end', () => {
      clearTimeout(t);
      if (body.includes('"error"')) {
        const errMsg = body.match(/"error":"([^"]+)"/);
        results.push(`${m}: FAIL - ${errMsg ? errMsg[1] : 'unknown'}`);
      } else if (body.includes('"content"')) {
        results.push(`${m}: OK`);
      } else {
        results.push(`${m}: NO RESPONSE`);
      }
      test();
    });
  });

  req.on('error', (e) => {
    results.push(`${m}: ERROR - ${e.message}`);
    test();
  });

  req.write(data);
  req.end();
}

test();
