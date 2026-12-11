/**
 * The workspace's visual editions — the palettes the header switcher and
 * Settings → Appearance move between. Each edition repaints the whole app
 * through `.app.edition-*` variables in index.css.
 */

export type Edition = 'florence' | 'edo' | 'frontier' | 'meridian';

export type EditionMeta = {
  /** Short name on the switcher button and the settings card. */
  label: string;
  /** Era chip in the topbar, e.g. "Firenze · 1476". */
  heritage: string;
  /** Vertical mark down the workspace edge. */
  mark: string;
  /** Sequence line above the thread title. */
  sequence: string;
  /** Paper / ink / accent — the swatch bands on the settings card. */
  swatch: [string, string, string];
};

/** Chronological order: the switcher grid and the settings grid read this. */
export const EDITION_ORDER: Edition[] = [
  'florence',
  'edo',
  'frontier',
  'meridian',
];

export const EDITIONS: Record<Edition, EditionMeta> = {
  florence: {
    label: 'Firenze',
    heritage: 'Firenze · 1476',
    mark: 'Plume / Firenze / Memory 01',
    sequence: 'Sequence 01 · Agent memory',
    swatch: ['#e7e2d7', '#1b1d1a', '#b3262d'],
  },
  edo: {
    label: 'Edo',
    heritage: 'Edo · 1603',
    mark: 'Plume / Edo / Memory 02',
    sequence: 'Sequence 02 · Ink protocol',
    swatch: ['#e4e2e8', '#221f33', '#8e2a63'],
  },
  frontier: {
    label: 'Frontier',
    heritage: 'The Colonies · 1776',
    mark: 'Plume / Frontier / Memory 03',
    sequence: 'Sequence 03 · Frontier protocol',
    swatch: ['#e4eae8', '#172e3b', '#a52028'],
  },
  meridian: {
    label: 'Meridian',
    heritage: 'Meridian · 1889',
    mark: 'Plume / Meridian / Memory 04',
    sequence: 'Sequence 04 · Meridian ledger',
    swatch: ['#e3e5dd', '#182019', '#0e6b5f'],
  },
};

/** Reads a persisted edition safely; anything unknown falls back to Firenze. */
export function readEdition(value: string | null): Edition {
  return EDITION_ORDER.includes(value as Edition)
    ? (value as Edition)
    : 'florence';
}
