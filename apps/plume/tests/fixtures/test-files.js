const http = require('http');

const tests = [
  { msg: 'make a pdf about python programming', name: 'PDF' },
  { msg: 'make an excel file with student data', name: 'Excel' },
  { msg: 'create a text file with hello world', name: 'Text' }
];

async function runTest(test) {
  return new Promise((resolve) => {
    const data = JSON.stringify({
      message: test.msg,
      model: 'groq/openai/gpt-oss-20b',
      history: [],
      mode: 'chat',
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
      let output = '';
      res.on('data', (chunk) => { output += chunk.toString(); });
      res.on('end', () => { 
        console.log(`\n=== ${test.name} Test ===`);
        console.log(output.substring(0, 500));
        resolve();
      });
    });

    req.on('error', (e) => { console.error('Error:', e.message); resolve(); });
    req.write(data);
    req.end();
  });
}

(async () => {
  for (const test of tests) {
    await runTest(test);
  }
  console.log('\n=== All Done ===');
})();
