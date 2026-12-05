import {
  codeEditStillRequired,
  getAgentToolProblem,
  isSuccessfulCodeEdit,
  isSuccessfulVerification,
  isVerificationToolCall,
} from '../../backend/src/core/agent/prompts';
import { detectMode } from '../../frontend/src/modeDetect';

const checks: [string, boolean][] = [
  ['generic code request selects code mode', detectMode('code the worm gpt', 'chat') === 'code'],
  ['implementation plus test request stays in code mode', detectMode('code a new feature and then test it', 'chat') === 'code'],
  ['Hindi code request selects code mode', detectMode('project code kro', 'chat') === 'code'],
  ['test-only request keeps test mode', detectMode('run npm test and summarize failures', 'chat') === 'test'],
  ['explain-code request keeps explain mode', detectMode('explain this code', 'chat') === 'explain'],
  ['code mode without an edit cannot finish', codeEditStillRequired('code', false)],
  ['code mode can finish after a successful edit', !codeEditStillRequired('code', true)],
  ['non-code modes do not require an edit', !codeEditStillRequired('test', false)],
  ['successful file write counts as an edit', isSuccessfulCodeEdit('file_write', 'Written: src/main.js (8 bytes)')],
  ['successful file edit counts as an edit', isSuccessfulCodeEdit('file_edit', 'Edited: src/main.js (1 replacements)')],
  ['successful path-tagged save counts as an edit', isSuccessfulCodeEdit('file_saved', 'Saved main.js (8 bytes)')],
  ['reads do not count as edits', !isSuccessfulCodeEdit('file_read', 'source text')],
  ['failed writes do not count as edits', !isSuccessfulCodeEdit('file_write', 'Error: permission denied')],
  ['test commands are verification attempts', isVerificationToolCall('shell', 'npm test')],
  ['ordinary shell commands are not verification attempts', !isVerificationToolCall('shell', 'git status')],
  ['passing tests count as verified', isSuccessfulVerification('shell', 'npm test', '12 passed, 0 failed', 0)],
  ['nonzero test exit does not count as verified', !isSuccessfulVerification('shell', 'npm test', 'tests failed', 1)],
  ['failing test output does not count as verified', !isSuccessfulVerification('shell', 'npm test', '2 failed, 8 passed', 0)],
  ['successful browser inspection counts as verified', isSuccessfulVerification('browser_inspect', '', 'Inspected http://localhost:3000 at 1440x960 (HTTP 200).\nBrowser errors: none')],
  ['failed browser inspection does not count as verified', !isSuccessfulVerification('browser_inspect', '', 'Error: Backend not running.')],
  ['browser errors do not count as verified', !isSuccessfulVerification('browser_inspect', '', 'Inspected http://localhost:3000 at 1440x960 (HTTP 200).\nBrowser errors:\n- page error: failed')],
  ['nonzero tool exits produce a visible problem', getAgentToolProblem('shell', 'SyntaxError: invalid token', 1)?.summary === 'shell exited with code 1'],
  ['browser console errors produce a visible problem', getAgentToolProblem('browser_inspect', 'Browser errors:\n- page error: missing function')?.summary.includes('missing function') === true],
  ['clean successful tools do not report a problem', getAgentToolProblem('shell', '12 passed, 0 failed', 0) === null],
];

let failures = 0;
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  if (!passed) failures++;
}

console.log(`\n${checks.length - failures} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);