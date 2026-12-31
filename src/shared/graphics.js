/** Graphics that live inside the processor, not on a card of their own. The name is all that every system gives. */
export function builtIn(name) {
  const n = name.replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ');
  if (/^Apple|Basic Display/i.test(n)) return true;
  if (/Arc/i.test(n)) return !/Arc (Pro )?[AB]\d{2,3}/i.test(n);   // Arc A770 and Arc Pro B50 are cards, Arc 140V is not
  if (/Intel/i.test(n)) return /HD|Iris|Graphics/i.test(n);
  return /Radeon Graphics|Radeon R\d Graphics|Radeon \d{3}M\b|Radeon (RX )?Vega \d{1,2}\b/i.test(n) && !/Vega (56|64)\b/i.test(n);
}
