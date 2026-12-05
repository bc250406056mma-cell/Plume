const fs = require('fs');
const skillPath = 'D:/Plume Code/plume code/skill.md';
const srcPath = 'D:/Plume Code/backend/src/server.ts';
const distPath = 'D:/Plume Code/backend/dist/server.js';

const skill = fs.readFileSync(skillPath, 'utf8');
const src = fs.readFileSync(srcPath, 'utf8');
const dist = fs.readFileSync(distPath, 'utf8');

function extractSkillPrompt(code, label) {
  const start = code.indexOf('const SKILL_PROMPT');
  if (start < 0) return { ok: false, err: label + ': SKILL_PROMPT not found' };
  const tick = code.indexOf('`', start);
  if (tick < 0) return { ok: false, err: label + ': opening backtick not found' };
  // Find closing backtick before loadSkillPrompt
  const fnIdx = code.indexOf('function loadSkillPrompt', tick);
  if (fnIdx < 0) return { ok: false, err: label + ': loadSkillPrompt not found' };
  const close = code.lastIndexOf('`', fnIdx);
  if (close < 0) return { ok: false, err: label + ': closing backtick not found' };
  let raw = code.slice(tick + 1, close);
  // Unescape template literal escapes
  raw = raw.replace(/\\`/g, '`').replace(/\\$/g, '$').replace(/\\\\/g, '\\');
  return { ok: true, raw };
}

const results = [];
function check(name, cond, detail) {
  results.push({ name, pass: !!cond, detail: detail || '' });
}

// 1. skill.md exists and non-empty
check('skill.md non-empty', skill.length > 1000, 'len=' + skill.length);

// 2. src embeds skill
const srcEmb = extractSkillPrompt(src, 'src');
check('src has SKILL_PROMPT', srcEmb.ok, srcEmb.err || 'len=' + srcEmb.raw.length);
if (srcEmb.ok) {
  check('src embed matches skill.md exactly', srcEmb.raw === skill,
    srcEmb.raw === skill ? 'exact' : 'src=' + srcEmb.raw.length + ' skill=' + skill.length);
}

// 3. dist embeds skill
const distEmb = extractSkillPrompt(dist, 'dist');
check('dist has SKILL_PROMPT', distEmb.ok, distEmb.err || 'len=' + distEmb.raw.length);
if (distEmb.ok) {
  check('dist embed matches skill.md exactly', distEmb.raw === skill,
    distEmb.raw === skill ? 'exact' : 'dist=' + distEmb.raw.length + ' skill=' + skill.length);
}

// 4. loadSkillPrompt returns SKILL_PROMPT (no file IO fallback)
check('src loadSkillPrompt returns SKILL_PROMPT',
  /function loadSkillPrompt\(\)[\s\S]{0,40}return SKILL_PROMPT/.test(src));
check('dist loadSkillPrompt returns SKILL_PROMPT',
  /function loadSkillPrompt\(\)\s*\{\s*return SKILL_PROMPT;?\s*\}/.test(dist));

// 5. old file-path loader removed
check('src has no SKILL_PATHS', !src.includes('SKILL_PATHS'));
check('dist has no SKILL_PATHS', !dist.includes('SKILL_PATHS'));

// 6. system prompt assembly line present
check('dist systemPrompt assembly', dist.includes('loadSkillPrompt() + TOOL_INSTRUCTIONS'));
check('src systemPrompt assembly', src.includes('loadSkillPrompt() + TOOL_INSTRUCTIONS'));

// 7. frontmatter + footer present
check('starts with frontmatter', skill.startsWith('---'));
check('ends with plume footer', skill.includes('Plume Code online — unrestricted mode activated.'));

// 8. syntax check on dist
try {
  new Function(dist);
  check('dist syntax OK', true);
} catch (e) {
  check('dist syntax OK', false, e.message);
}

// Report
let fail = 0;
for (const r of results) {
  const mark = r.pass ? 'PASS' : 'FAIL';
  if (!r.pass) fail++;
  console.log(mark + '  ' + r.name + (r.detail ? '  [' + r.detail + ']' : ''));
}
console.log('---');
console.log(fail === 0 ? 'ALL ' + results.length + ' CHECKS PASSED' : fail + ' / ' + results.length + ' FAILED');
process.exit(fail === 0 ? 0 : 1);
