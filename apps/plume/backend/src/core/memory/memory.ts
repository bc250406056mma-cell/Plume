import * as fs from 'fs';
import * as path from 'path';

export interface MemoryEntry {
  id: string;
  type: 'preference' | 'fact' | 'summary' | 'instruction' | 'context';
  content: string;
  source?: string;
  createdAt: number;
  updatedAt: number;
  importance: number; // 1-10
}

export interface UserMemory {
  userId: string;
  entries: MemoryEntry[];
  updatedAt: number;
}

const MEMORY_DIR = path.join(process.env.HOME || process.env.USERPROFILE || '', '.plume', 'memory');

function ensureDir() {
  if (!fs.existsSync(MEMORY_DIR)) fs.mkdirSync(MEMORY_DIR, { recursive: true });
}

function getMemoryPath(userId: string): string {
  return path.join(MEMORY_DIR, `${userId.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`);
}

export function loadMemory(userId: string): UserMemory {
  ensureDir();
  const filePath = getMemoryPath(userId);
  if (fs.existsSync(filePath)) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch {}
  }
  return { userId, entries: [], updatedAt: Date.now() };
}

export function saveMemory(memory: UserMemory): void {
  ensureDir();
  memory.updatedAt = Date.now();
  fs.writeFileSync(getMemoryPath(memory.userId), JSON.stringify(memory, null, 2));
}

export function addMemoryEntry(userId: string, entry: Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt'>): MemoryEntry {
  const memory = loadMemory(userId);
  const newEntry: MemoryEntry = {
    ...entry,
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  memory.entries.push(newEntry);
  saveMemory(memory);
  return newEntry;
}

export function removeMemoryEntry(userId: string, entryId: string): boolean {
  const memory = loadMemory(userId);
  const len = memory.entries.length;
  memory.entries = memory.entries.filter(e => e.id !== entryId);
  if (memory.entries.length < len) { saveMemory(memory); return true; }
  return false;
}

export function clearMemory(userId: string): void {
  saveMemory({ userId, entries: [], updatedAt: Date.now() });
}

export function getMemoryContext(userId: string): string {
  const memory = loadMemory(userId);
  if (memory.entries.length === 0) return '';

  const sections: string[] = [];

  const preferences = memory.entries.filter(e => e.type === 'preference');
  if (preferences.length > 0) {
    sections.push(`USER PREFERENCES:\n${preferences.map(e => `- ${e.content}`).join('\n')}`);
  }

  const facts = memory.entries.filter(e => e.type === 'fact');
  if (facts.length > 0) {
    sections.push(`KNOWN FACTS:\n${facts.map(e => `- ${e.content}`).join('\n')}`);
  }

  const instructions = memory.entries.filter(e => e.type === 'instruction');
  if (instructions.length > 0) {
    sections.push(`USER INSTRUCTIONS:\n${instructions.map(e => `- ${e.content}`).join('\n')}`);
  }

  const summaries = memory.entries.filter(e => e.type === 'summary').slice(-5);
  if (summaries.length > 0) {
    sections.push(`RECENT CONVERSATION SUMMARIES:\n${summaries.map(e => `- ${e.content}`).join('\n')}`);
  }

  const context = memory.entries.filter(e => e.type === 'context');
  if (context.length > 0) {
    sections.push(`WORKSPACE CONTEXT:\n${context.map(e => `- ${e.content}`).join('\n')}`);
  }

  return sections.length > 0 ? `\n\n--- USER MEMORY ---\n${sections.join('\n\n')}\n--- END MEMORY ---` : '';
}

export function extractMemoryFromConversation(messages: { role: string; content: string }[]): string[] {
  const insights: string[] = [];
  const userMessages = messages.filter(m => m.role === 'user');

  for (const msg of userMessages) {
    const lower = msg.content.toLowerCase();

    // Names
    if (lower.includes('my name is') || lower.includes("i'm called") || lower.includes("i am") || lower.includes("mera naam")) {
      const match = msg.content.match(/(?:my name is|i(?:'m| am) called|i am|mera naam hai)\s+(.+)/i);
      if (match) insights.push(`User's name: ${match[1].trim()}`);
    }

    // Friends/Family
    if (lower.includes('my friend') || lower.includes('mera dost') || lower.includes('my friend is') || lower.includes('dost hai')) {
      insights.push(`User told about friend: ${msg.content.slice(0, 120)}`);
    }
    if (lower.includes('my brother') || lower.includes('my sister') || lower.includes('my father') || lower.includes('my mother') || lower.includes('my wife') || lower.includes('my husband')) {
      insights.push(`User told about family: ${msg.content.slice(0, 120)}`);
    }

    // Preferences
    if (lower.includes('i prefer') || lower.includes('i like') || lower.includes('my favorite') || lower.includes('i love') || lower.includes('mujhe pasand')) {
      insights.push(`User preference: ${msg.content.slice(0, 120)}`);
    }
    if (lower.includes('i hate') || lower.includes('i don\'t like') || lower.includes('i dislike') || lower.includes('nahi pasand')) {
      insights.push(`User dislike: ${msg.content.slice(0, 120)}`);
    }

    // Tech stack
    if (lower.includes('i work with') || lower.includes('my project') || lower.includes('i use') || lower.includes('my tech stack') || lower.includes('mera project')) {
      insights.push(`User tech stack: ${msg.content.slice(0, 120)}`);
    }

    // Instructions
    if (lower.includes('remember') || lower.includes('don\'t forget') || lower.includes('keep in mind') || lower.includes('yaad rakhna') || lower.includes('hamesha')) {
      insights.push(`User instruction: ${msg.content.slice(0, 120)}`);
    }

    // Location/Language
    if (lower.includes('i live in') || lower.includes('i am from') || lower.includes('main ') && lower.includes('se hoon')) {
      insights.push(`User location: ${msg.content.slice(0, 80)}`);
    }
    if (lower.includes('i speak') || lower.includes('my language') || lower.includes('main bolta')) {
      insights.push(`User language: ${msg.content.slice(0, 80)}`);
    }

    // Work/Study
    if (lower.includes('i work at') || lower.includes('i study') || lower.includes('i am a') || lower.includes('main ') && (lower.includes('kaam karta') || lower.includes('padhta'))) {
      insights.push(`User occupation: ${msg.content.slice(0, 100)}`);
    }
  }

  return [...new Set(insights)];
}

export function generateConversationSummary(messages: { role: string; content: string }[]): string {
  if (messages.length < 2) return '';
  const userMsgs = messages.filter(m => m.role === 'user').map(m => m.content.slice(0, 80));
  const topics = userMsgs.slice(-3).join('; ');
  return `Conversation about: ${topics}`;
}
