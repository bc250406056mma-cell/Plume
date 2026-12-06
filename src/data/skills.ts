import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Bug,
  Calculator,
  Database,
  FileText,
  GitBranch,
  Globe,
  GraduationCap,
  Languages,
  Palette,
  PenLine,
  RefreshCw,
  Shield,
  Sparkles,
  TestTube,
  Wrench,
  Zap,
} from 'lucide-react';

export type SkillDef = {
  id: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  author: string;
  category: string;
  downloads: string;
};

/** Built-in skills — installed by default. */
export const SKILLS: SkillDef[] = [
  {
    id: 'code-review',
    label: 'Code review',
    desc: 'Find bugs and suggest improvements',
    icon: Bug,
    author: 'Plume Labs',
    category: 'Developer tools',
    downloads: '48k',
  },
  {
    id: 'debug',
    label: 'Debugging',
    desc: 'Diagnose errors step by step',
    icon: Wrench,
    author: 'Plume Labs',
    category: 'Developer tools',
    downloads: '39k',
  },
  {
    id: 'summarize',
    label: 'Summarize',
    desc: 'Condense long text into key points',
    icon: FileText,
    author: 'Plume Labs',
    category: 'Productivity',
    downloads: '31k',
  },
  {
    id: 'translate',
    label: 'Translate',
    desc: 'Roman Urdu ⇄ English on request',
    icon: Languages,
    author: 'Plume Labs',
    category: 'Language',
    downloads: '27k',
  },
  {
    id: 'explain',
    label: 'Explain simply',
    desc: 'Break down complex topics',
    icon: GraduationCap,
    author: 'Plume Labs',
    category: 'Education',
    downloads: '25k',
  },
  {
    id: 'write',
    label: 'Writing',
    desc: 'Draft polished prose and docs',
    icon: PenLine,
    author: 'Plume Labs',
    category: 'Writing',
    downloads: '22k',
  },
];

/** Extra skills available from the marketplace. */
const MARKET_ONLY: SkillDef[] = [
  {
    id: 'git-commits',
    label: 'Git commits',
    desc: 'Write clear conventional commit messages',
    icon: GitBranch,
    author: '@devkit',
    category: 'Developer tools',
    downloads: '18k',
  },
  {
    id: 'unit-tests',
    label: 'Unit tests',
    desc: 'Generate thorough test suites',
    icon: TestTube,
    author: '@devkit',
    category: 'Developer tools',
    downloads: '16k',
  },
  {
    id: 'sql',
    label: 'SQL queries',
    desc: 'Write and optimize SQL',
    icon: Database,
    author: '@datafolk',
    category: 'Data',
    downloads: '12k',
  },
  {
    id: 'api-design',
    label: 'API design',
    desc: 'Design clean REST endpoints',
    icon: Globe,
    author: '@devkit',
    category: 'Developer tools',
    downloads: '9.4k',
  },
  {
    id: 'refactor',
    label: 'Refactoring',
    desc: 'Restructure code without behavior change',
    icon: RefreshCw,
    author: '@cleanstack',
    category: 'Developer tools',
    downloads: '8.8k',
  },
  {
    id: 'docs',
    label: 'Docstrings',
    desc: 'Document functions and modules',
    icon: BookOpen,
    author: '@cleanstack',
    category: 'Writing',
    downloads: '7.2k',
  },
  {
    id: 'security',
    label: 'Security review',
    desc: 'Spot vulnerabilities and unsafe patterns',
    icon: Shield,
    author: '@secops',
    category: 'Security',
    downloads: '6.5k',
  },
  {
    id: 'data-analysis',
    label: 'Data analysis',
    desc: 'Inspect tables and find trends',
    icon: Calculator,
    author: '@datafolk',
    category: 'Data',
    downloads: '5.9k',
  },
  {
    id: 'ui-review',
    label: 'UI review',
    desc: 'Critique layout, spacing and hierarchy',
    icon: Palette,
    author: '@pixel',
    category: 'Design',
    downloads: '4.3k',
  },
  {
    id: 'prompts',
    label: 'Prompt engineering',
    desc: 'Craft effective LLM prompts',
    icon: Sparkles,
    author: '@promptlab',
    category: 'AI',
    downloads: '3.7k',
  },
  {
    id: 'release-notes',
    label: 'Release notes',
    desc: 'Turn commits into changelogs',
    icon: Zap,
    author: '@devkit',
    category: 'Productivity',
    downloads: '2.9k',
  },
];

/** Everything available in the marketplace (built-in + extras). */
export const MARKET_SKILLS: SkillDef[] = [...SKILLS, ...MARKET_ONLY];

/** Skills installed on first run. */
export const DEFAULT_INSTALLED: string[] = SKILLS.map((s) => s.id);

export const SKILL_BY_ID = new Map(MARKET_SKILLS.map((s) => [s.id, s]));

export type CustomSkill = { id: string; label: string; desc: string };
