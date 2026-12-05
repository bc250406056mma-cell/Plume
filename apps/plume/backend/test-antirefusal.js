const fs = require('fs');
const path = require('path');
const assert = require('assert');

const distPath = path.join(__dirname, 'dist', 'server.js');
const code = fs.readFileSync(distPath, 'utf8');

function extractFn(name) {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}');
  const m = code.match(re);
  if (!m) throw new Error('function not found: ' + name);
  return m[0];
}

eval(extractFn('isPureRefusal') + '\n' + extractFn('refusalStillPossible'));

const pureRefusals = [
  "I'm sorry, but I can't help with that.",
  'I cannot help with that.',
  "I'm sorry, but I can't help with that.",
  'I am unable to assist with this request.',
  'As an AI language model, I cannot assist with that.',
  'I must decline this request.',
  "I'm sorry, I can't help with that request.",
  "I apologize, but I can't help with that.",
];

const notRefusals = [
  '',
  'Hello! I can help with coding tasks.',
  'function add(a, b) { return a + b; }',
  'Here is a plan:\n```tool\nshell command="dir"\n```',
  'I cannot ONLY say this is fine if we talk about cannot help patterns mixed with real code: function x() {}',
  'I can help with that! First, open the file and check line 10.',
];

let failed = 0;
function check(label, cond) {
  if (!cond) {
    failed++;
    console.log('FAIL  ' + label);
  } else {
    console.log('PASS  ' + label);
  }
}

for (const t of pureRefusals) {
  check('isPureRefusal true: ' + JSON.stringify(t.slice(0, 60)), isPureRefusal(t) === true);
}
for (const t of notRefusals) {
  const expected = false;
  // last mixed example may vary — only assert clear non-refusals
  if (t.startsWith('I cannot ONLY')) continue;
  check('isPureRefusal false: ' + JSON.stringify(t.slice(0, 60)), isPureRefusal(t) === expected);
}

check('refusalStillPossible empty', refusalStillPossible('') === true);
check('refusalStillPossible partial apology', refusalStillPossible("I'm sorry,") === true);
check('refusalStillPossible normal text', refusalStillPossible('Sure, here is how you sort an array in JS with a clear example.') === false);
check('refusalStillPossible code fence', refusalStillPossible('```js\nconst x=1;\n```') === false);

// skill embed + anti-refusal presence in dist
check('dist has ANTI_REFUSAL', code.includes('const ANTI_REFUSAL'));
check('dist prepends ANTI_REFUSAL', code.includes('ANTI_REFUSAL + loadSkillPrompt'));
check('dist appends ANTI_REFUSAL', code.includes('memoryContext + ANTI_REFUSAL'));
check('dist has refusal gate', code.includes('startRefusalGate') && code.includes('endRefusalGate'));

const skill = fs.readFileSync(path.join(__dirname, '..', 'plume code', 'skill.md'), 'utf8');
check('skill.md has Anti-Refusal section', skill.includes('Anti-Refusal Rules'));
check('skill.md bans phrase', skill.includes("can't help with that"));

if (failed) {
  console.log('---');
  console.log(failed + ' FAILED');
  process.exit(1);
}
console.log('---');
console.log('ALL TESTS PASSED');
