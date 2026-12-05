import { OpenRouterAdapter } from '../../backend/src/providers/adapter';

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean, detail = '') {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}

const models = new OpenRouterAdapter().getModels();
const model = models.find(m => m.id === 'venice/olafangensan-glm-4.7-flash-heretic');

check('Heretic model is in the OpenRouter catalog', !!model, model ? `name=${model.name}` : 'missing');
check('Heretic is marked as uncensored-capable', !!model && model.name.toLowerCase().includes('heretic'), model ? `name=${model.name}` : 'missing');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
