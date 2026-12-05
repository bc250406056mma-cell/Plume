const fs = require('fs');
const s = fs.readFileSync('D:/Plume Code/backend/src/server.ts', 'utf8');
const lines = s.split(/\r?\n/);
const ticks = [];
for (let n = 0; n < lines.length; n++) {
  const c = (lines[n].match(/`/g) || []).length;
  if (c) ticks.push([n + 1, c, lines[n].slice(0, 120)]);
}
console.log('lines', lines.length, 'backtick-lines', ticks.length);
console.log(ticks.slice(0, 15));
console.log('...');
console.log(ticks.slice(-15));
const i = s.indexOf('const SKILL_PROMPT: string = `');
const j = s.indexOf('function loadSkillPrompt(): string {');
const k = s.indexOf('const ANTI_REFUSAL');
console.log({ i, j, k });
console.log('before load:', JSON.stringify(s.slice(j - 40, j)));
