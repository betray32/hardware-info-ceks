// Which finding is worth a notice while the app stays open. Something already told waits before it is told again.
const AGAIN = { bad: 864e5, watch: 7 * 864e5, tip: 30 * 864e5 };

/** The same finding keeps its name while its figures move, except when damage grows: that is news. */
export const keyOf = (x) => [x.id, x.data.name ?? x.data.names ?? '', x.id === 'diskErrors' ? x.data.count : ''].join('|');

/** What has not been told lately and was already there in the reading before, the most important first. */
export function untold(found, told, before, now) {
  return found.filter((x) => { const k = keyOf(x), at = told[k]; return before.has(k) && !(at <= now && now - at < AGAIN[x.level]); });
}
/** Adds what was just seen and forgets what no longer matters. */
export function tell(told, found, now) {
  return Object.fromEntries([...Object.entries(told).filter(([, at]) => at <= now && now - at < AGAIN.tip), ...found.map((x) => [keyOf(x), now])]);
}
