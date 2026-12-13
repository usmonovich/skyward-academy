// The Russian language pack: UI strings and every content translation. Loaded on demand as its own chunk
// (see loadPack in core.ts), so English-only sessions never download it until it is prefetched for offline use.
import type { LocalePack } from '../core';
import { emptyPack, type ContentKind, type ContentPack } from '../content/schema';
import { ru } from './ui';

const files = import.meta.glob<Record<string, unknown>>('./content/*/*.json', { eager: true, import: 'default' });

/** Merges src/i18n/ru/content/<kind>/<chunk>.json into one pack per kind. */
export function mergeContent(entries: Record<string, Record<string, unknown>>): ContentPack {
  const pack = emptyPack();
  for (const [path, data] of Object.entries(entries)) {
    const kind = path.split('/').slice(-2)[0] as ContentKind;
    if (!(kind in pack)) continue;
    Object.assign(pack[kind] as Record<string, unknown>, data);
  }
  return pack;
}

/** Content files by path, for the audit (duplicate ids, files in unknown folders). */
export const ruContentFiles = files;
export const ruPack: LocalePack = { ui: ru, content: mergeContent(files) };
