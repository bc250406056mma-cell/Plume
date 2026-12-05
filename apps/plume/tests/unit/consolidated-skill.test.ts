import { strict as assert } from 'node:assert';
import {
  getAgentRolePrompts,
  getCommandOverlay,
  getFastPrompt,
  getModePrompt,
  getSystemPromptBase,
  getToolInstructions,
  loadSkillPrompt,
} from '../../backend/src/core/agent/prompts';

assert.match(loadSkillPrompt(), /Autonomous Project Completion/);
assert.doesNotMatch(loadSkillPrompt(), /PLUME:BEGIN:/);
assert.match(getSystemPromptBase(), /autonomous software engineering agent/i);
assert.match(getFastPrompt(), /coding agent/i);
assert.match(getToolInstructions(), /browser_inspect/);
assert.match(getModePrompt('agent'), /MODE: AGENT/i);
assert.match(getModePrompt('code'), /NON-NEGOTIABLE OUTCOME/i);
assert.match(getModePrompt('test'), /MODE: TESTING/i);
assert.match(getAgentRolePrompts(), /tester/i);
assert.match(getCommandOverlay('/test'), /Run and stabilize tests/i);
assert.equal(getCommandOverlay('/not-a-command'), '');

console.log('PASS consolidated Plume skill sections and runtime prompt selection');
