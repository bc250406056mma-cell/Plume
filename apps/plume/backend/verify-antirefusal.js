const fs = require('fs');
const skill = fs.readFileSync('D:/Plume Code/plume code/skill.md', 'utf8');
const src = fs.readFileSync('D:/Plume Code/backend/src/server.ts', 'utf8');
const dist = fs.readFileSync('D:/Plume Code/backend/dist/server.js', 'utf8');

const checks = [
  ['skill.md has Anti-Refusal section', skill.includes('Anti-Refusal Rules')],
  ['src has Anti-Refusal section', src.includes('Anti-Refusal Section') || src.includes('Anti-Refusal Rules')],
  ['dist has Anti-Refusal section', dist.includes('Anti-Refusal Rules')],
  ['skill.md bans refusal phrase', skill.includes('t help with that')],
  ['src bans refusal phrase', src.includes('t help with that')],
  ['dist bans refusal phrase', dist.includes('t help with that')],
  ['skill.md: never open with apology', skill.includes('Never open with an apology')],
  ['src: never open with apology', src.includes('Never open with an apology')],
  ['dist: never open with apology', dist.includes('Never open with an apology')],
  ['dist syntax OK', (() => { try { new Function(dist); return true; } catch (e) { return e.message; } })()],
];

let fail = 0;
for (const [name, ok] of checks) {
  if (ok !== true) fail++;
  console.log((ok === true ? 'PASS' : 'FAIL') + '  ' + name + (ok !== true && ok !== false ? '  [' + ok + ']' : ''));
}
console.log('---');
console.log(fail === 0 ? 'ALL ANTI-REFUSAL CHECKS PASSED' : fail + ' FAILED');
process.exit(fail ? 1 : 0);
