/**
 * The workspace's visual editions — the palettes Settings → Appearance
 * switches between. Each edition repaints the app through `.app.edition-*`
 * CSS variables; Tangent (the default) is the `:root` skin in tangent.css.
 */

export type Edition = 'tangent' | 'florence' | 'edo' | 'frontier' | 'meridian';

export type EditionMeta = {
  /** Short name on the settings card. */
  label: string;
  /** One-line description under the name. */
  note: string;
  /** Paper / ink / accent — the swatch bands on the card. */
  swatch: [string, string, string];
};

/** Display order: newest first, Tangent leads as the default. */
export const EDITION_ORDER: Edition[] = [
  'tangent',
  'florence',
  'edo',
  'frontier',
  'meridian',
];

export const EDITIONS: Record<Edition, EditionMeta> = {
  tangent: {
    label: 'Tangent',
    note: 'Warm paper · coral',
    swatch: ['#fbfaf7', '#25241f', '#ff5e3a'],
  },
  florence: {
    label: 'Firenze',
    note: 'Parchment · crimson',
    swatch: ['#e7e2d7', '#1b1d1a', '#b3262d'],
  },
  edo: {
    label: 'Edo',
    note: 'Lilac washi · plum',
    swatch: ['#e4e2e8', '#221f33', '#8e2a63'],
  },
  frontier: {
    label: 'Frontier',
    note: 'Cool navy · crimson',
    swatch: ['#e4eae8', '#172e3b', '#a52028'],
  },
  meridian: {
    label: 'Meridian',
    note: 'Olive paper · teal',
    swatch: ['#e3e5dd', '#182019', '#0e6b5f'],
  },
};

/** Reads a persisted edition safely; anything unknown falls back to Tangent. */
export function readEdition(value: string | null): Edition {
  return EDITION_ORDER.includes(value as Edition)
    ? (value as Edition)
    : 'tangent';
}
