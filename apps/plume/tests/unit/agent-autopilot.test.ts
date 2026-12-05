import { strict as assert } from 'node:assert';
import {
  buildResumePrompt,
  isResumableMode,
  MAX_AGENT_RESUME_ATTEMPTS,
  MAX_AGENT_RESUME_AGE_MS,
  parsePendingAgentRun,
  permissionModeFor,
  workspaceRootsMatch,
  type PendingAgentRun,
} from '../../frontend/src/agentResume';

const now = 1_800_000_000_000;
const pending: PendingAgentRun = {
  conversationId: 'conv-1',
  mode: 'code',
  prompt: 'Add a feature and test it',
  workspaceRoot: 'D:\\Work\\Project',
  startedAt: now - 1000,
  attempts: 1,
};

assert.equal(permissionModeFor('agent', null), 'auto');
assert.equal(permissionModeFor('code', null), 'auto');
assert.equal(permissionModeFor('chat', null), 'ask');
assert.equal(permissionModeFor('agent', 'ask'), 'ask');
assert.equal(permissionModeFor('chat', 'auto'), 'auto');
assert.equal(isResumableMode('code'), true);
assert.equal(isResumableMode('chat'), false);
assert.equal(workspaceRootsMatch('D:\\Work\\Project\\', 'd:/work/project'), true);
assert.equal(workspaceRootsMatch('D:\\Work\\Other', 'D:\\Work\\Project'), false);
assert.deepEqual(parsePendingAgentRun(JSON.stringify(pending), now), pending);
assert.equal(parsePendingAgentRun('{bad json', now), null);
assert.equal(parsePendingAgentRun(JSON.stringify({ ...pending, mode: 'chat' }), now), null);
assert.equal(parsePendingAgentRun(JSON.stringify({ ...pending, startedAt: now - MAX_AGENT_RESUME_AGE_MS - 1 }), now), null);
assert.equal(parsePendingAgentRun(JSON.stringify({ ...pending, attempts: MAX_AGENT_RESUME_ATTEMPTS }), now), null);
assert.match(buildResumePrompt(pending), /re-read relevant files/i);
assert.match(buildResumePrompt(pending), /Add a feature and test it/);

console.log('PASS autopilot permission and resume policies');
