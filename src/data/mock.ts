export type Msg = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
};

export const PROJECTS = ['plume-web', 'heretic', 'mobile-app'];

export const CHANGES = ['fix: composer alignment', 'feat: dark theme tokens'];

export const RECENTS = [
  'Refactor auth middleware',
  'Design system cleanup',
  'Debug flaky test suite',
  'Plan v2 release',
  'Write API documentation',
];

export const CHIPS = [
  { label: 'Write code', icon: 'code' },
  { label: 'Debug an error', icon: 'bug' },
  { label: 'Explain a file', icon: 'file' },
  { label: 'Plan a feature', icon: 'lightbulb' },
];

let seq = 0;
export const nextId = () => `m${++seq}`;

export const MOCK_REPLY =
  "I'll take a look at that first.\n\nHere's the plan:\n1. Inspect the relevant files and understand the current structure\n2. Make a small, focused change\n3. Verify it behaves the way you'd expect\n\nWant me to go ahead?";
