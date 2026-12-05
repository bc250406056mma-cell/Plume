const fs = require('fs');
const skill = fs.readFileSync('D:/Plume Code/plume code/skill.md', 'utf8');
const esc = skill.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
const src = fs.readFileSync('D:/Plume Code/backend/src/server.ts', 'utf8');
const startMark = 'const SKILL_PROMPT: string = `';
const endMark = '\nfunction loadSkillPrompt(): string {';
const i = src.indexOf(startMark);
const j = src.indexOf(endMark);
if (i < 0 || j < 0) {
  console.error('markers not found', { i, j });
  process.exit(1);
}
const next = src.slice(0, i + startMark.length) + esc + '`;\n' + src.slice(j + 1);
fs.writeFileSync('D:/Plume Code/backend/src/server.ts', next);
console.log('embedded ok skillLen=' + skill.length + ' srcLen=' + next.length);
