const http = require('http');

const data = JSON.stringify({
  message: 'what are your capabilities as a coding agent?',
  model: 'groq/openai/gpt-oss-20b',
  history: [],
  mode: 'agent',
  userId: 'test'
});

const options = {
  hostname: 'localhost',
  port: 3001,
  path: '/api/chat',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = http.request(options, (res) => {
  res.on('data', (chunk) => { process.stdout.write(chunk.toString()); });
  res.on('end', () => { console.log('\n\n--- Done ---'); });
});

req.on('error', (e) => { console.error('Error:', e.message); });
req.write(data);
req.end();
