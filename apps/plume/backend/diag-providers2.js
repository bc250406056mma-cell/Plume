require('dotenv').config();
const { providerRegistry } = require('./dist/provider-adapter');
(async () => {
  const available = await providerRegistry.getAvailable();
  console.log('available:', available.map(p => p.id).join(',') || '(none)');
  for (const p of available.slice(0, 4)) {
    const models = p.getModels();
    console.log(p.id, 'models0=', models[0] && models[0].id, 'count=', models.length);
    try {
      let out = '';
      const t0 = Date.now();
      let first = null;
      const r = await p.stream(models[0].id, [{role:'user',content:'say OK'}], 'Reply with OK only', (c) => { if (!first) first = Date.now()-t0; out += c; });
      console.log(JSON.stringify({ p: p.id, m: models[0].id, err: r.error, len: (r.content||out||'').length, firstMs: first, totalMs: Date.now()-t0, snip: (r.content||out||'').slice(0,100) }));
    } catch (e) { console.log(p.id, 'THROW', e.message); }
  }
})().catch(e => console.error(e));
