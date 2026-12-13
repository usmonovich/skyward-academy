// Types for the UI dictionaries. The English dictionary defines the shape; every other language must provide exactly
// the same keys (checked by TypeScript through `satisfies UiOf<typeof en>` and again by the localization audit).
import type { en } from './en/ui';

/** A pluralised message. English uses one/other; Russian one/few/many/other (Intl.PluralRules categories). */
export interface Plural { __plural: true; one: string; few?: string; many?: string; other: string }
export const pl = (forms: Omit<Plural, '__plural'>): Plural => ({ __plural: true, ...forms });
export const isPlural = (v: unknown): v is Plural => !!v && typeof v === 'object' && (v as Plural).__plural === true;

/** Same keys as T, every leaf a string or a Plural. */
export type UiOf<T> = { [K in keyof T]: T[K] extends string ? string : T[K] extends Plural ? Plural : UiOf<T[K]> };
export type UiShape = UiOf<typeof en>;

type Paths<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural ? `${P}${K}` : Paths<T[K], `${P}${K}.`>;
}[keyof T & string];
/** Every valid translation key, for example `nav.home` or `home.lessonsLeft`. */
export type TKey = Paths<typeof en>;
