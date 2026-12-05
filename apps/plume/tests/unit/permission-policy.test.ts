import { strict as assert } from 'node:assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { getWorkspaceRoot, setWorkspaceRoot } from '../../backend/src/core/state';
import { permissionRequirementForCall } from '../../backend/src/security/permissions';

const originalRoot = getWorkspaceRoot();
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'plume-permission-policy-'));

try {
  assert.equal(setWorkspaceRoot(testRoot), true);
  fs.writeFileSync(path.join(testRoot, 'existing.ts'), 'old content', 'utf8');

  assert.deepEqual(permissionRequirementForCall('auto', 'shell command="npm test"'), {
    tool: 'shell',
    required: false,
    alwaysPrompt: false,
  });
  assert.equal(permissionRequirementForCall('auto', 'shell command="git status"').required, false);
  assert.equal(permissionRequirementForCall('auto', 'shell command="git push origin main"').alwaysPrompt, true);
  assert.equal(permissionRequirementForCall('auto', 'shell command="rm -rf src"').alwaysPrompt, true);
  assert.equal(permissionRequirementForCall('auto', 'shell command="npm run deploy"').alwaysPrompt, true);
  assert.equal(permissionRequirementForCall('auto', 'file_delete path="old.ts"').alwaysPrompt, true);
  assert.equal(permissionRequirementForCall('auto', 'file_write path="new.ts" content="new"').required, false);
  assert.equal(permissionRequirementForCall('auto', 'file_write path="existing.ts" content="new"').alwaysPrompt, true);
  assert.equal(permissionRequirementForCall('ask', 'file_edit path="existing.ts" old="a" new="b"').required, true);
  assert.equal(permissionRequirementForCall('auto', 'file_write path="existing.ts" content="new"').alwaysPrompt, true);

  console.log('PASS hands-free permission policy and high-risk approvals');
} finally {
  setWorkspaceRoot(originalRoot);
  fs.rmSync(testRoot, { recursive: true, force: true });
}
