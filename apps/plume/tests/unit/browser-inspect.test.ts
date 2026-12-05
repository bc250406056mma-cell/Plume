import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { inspectBrowser } from '../../backend/src/tools/browser';

async function main() {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><title>Plume Browser Check</title></head><body><main>Live preview</main></body></html>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    const inspection = await inspectBrowser(`http://127.0.0.1:${address.port}`, 'mobile');
    assert.equal(inspection.viewport, 'mobile');
    assert.match(inspection.result, /390x844/);
    assert.match(inspection.result, /Plume Browser Check/);
    assert.match(inspection.result, /Live preview/);
    assert.match(inspection.image, /^data:image\/jpeg;base64,/);
    console.log('PASS live browser navigation, mobile viewport, diagnostics, and screenshot');
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

void main();
