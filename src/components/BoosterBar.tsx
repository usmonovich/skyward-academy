import { BOOSTERS, MAX_HELD, boosterBlurb, boosterName, boosterShort, type BoosterView } from '../game/engine';
import { t } from '../i18n/core';

/**
 * The booster bar: three slots for collected boosters (tap or press 1 to 3 to use one), the running boosters with their
 * time left, boosters that are cooling down, and the XP tokens collected. These are arcade power-ups, not real aircraft
 * systems, and the bar says so for screen readers.
 */
export function BoosterBar({ view, onUse, floating }: { view: BoosterView; onUse: (i: number) => void; floating?: boolean }) {
  const cooling = Object.entries(view.cooldown) as [keyof typeof BOOSTERS, number][];
  return (
    <div className={`boost-bar${floating ? ' floating' : ''}`} role="group" aria-label={t('flight.bar.group')}>
      {Array.from({ length: MAX_HELD }, (_, i) => {
        const k = view.held[i];
        if (!k) return <span key={i} className="boost-slot empty" aria-hidden="true" />;
        const b = BOOSTERS[k];
        return (
          <button key={i} type="button" className="boost-slot" style={{ ['--c' as string]: b.color }} onClick={() => onUse(i)} aria-label={t('flight.bar.slot', { name: boosterName(k), blurb: boosterBlurb(k), n: i + 1 })}>
            <span className="boost-glyph">{boosterShort(k)}</span><small>{i + 1}</small>
          </button>
        );
      })}
      {view.active.map((a) => {
        const b = BOOSTERS[a.kind];
        const left = Math.ceil(a.left);
        return (
          <span key={a.kind} className="boost-active" style={{ ['--c' as string]: b.color }} role="status" aria-label={t('flight.bar.active', { name: boosterName(a.kind), n: left })}>
            <span className="boost-glyph">{boosterShort(a.kind)}</span><b>{t('flight.bar.secs', { n: left })}</b><i style={{ width: `${Math.max(0, Math.min(1, a.left / a.total)) * 100}%` }} />
          </span>
        );
      })}
      {cooling.map(([k, left]) => <span key={k} className="boost-cool" aria-label={t('flight.bar.cooling', { name: boosterName(k), n: Math.ceil(left) })}>{boosterShort(k)} {t('flight.bar.secs', { n: Math.ceil(left) })}</span>)}
      {view.xpTokens > 0 && <span className="boost-xp" aria-label={t('flight.bar.xp', { n: view.xpTokens })}>{t('flight.bar.xpCount', { n: view.xpTokens })}</span>}
    </div>
  );
}
