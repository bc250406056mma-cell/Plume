import { Bug, FileText, GraduationCap, Languages, PenLine, Wrench } from 'lucide-react';

type Skill = {
  id: string;
  label: string;
  desc: string;
  icon: typeof Bug;
};

export const SKILLS: Skill[] = [
  {
    id: 'code-review',
    label: 'Code review',
    desc: 'Find bugs and suggest improvements',
    icon: Bug,
  },
  {
    id: 'debug',
    label: 'Debugging',
    desc: 'Diagnose errors step by step',
    icon: Wrench,
  },
  {
    id: 'summarize',
    label: 'Summarize',
    desc: 'Condense long text into key points',
    icon: FileText,
  },
  {
    id: 'translate',
    label: 'Translate',
    desc: 'Roman Urdu ⇄ English on request',
    icon: Languages,
  },
  {
    id: 'explain',
    label: 'Explain simply',
    desc: 'Break down complex topics',
    icon: GraduationCap,
  },
  {
    id: 'write',
    label: 'Writing',
    desc: 'Draft polished prose and docs',
    icon: PenLine,
  },
];
