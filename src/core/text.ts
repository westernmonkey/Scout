export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function tokenOverlap(a: string, b: string): number {
  const ta = new Set(normalize(a).split(" ").filter(Boolean));
  const tb = new Set(normalize(b).split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter++;
  }
  return inter / Math.max(ta.size, tb.size);
}

/** Dice coefficient on character bigrams — good for school name punctuation differences. */
export function bigramSimilarity(a: string, b: string): number {
  const left = normalize(a).replace(/\s+/g, "");
  const right = normalize(b).replace(/\s+/g, "");
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (left.length < 2 || right.length < 2) return left === right ? 1 : 0;

  const grams = (s: string): Map<string, number> => {
    const map = new Map<string, number>();
    for (let i = 0; i < s.length - 1; i++) {
      const g = s.slice(i, i + 2);
      map.set(g, (map.get(g) ?? 0) + 1);
    }
    return map;
  };

  const ga = grams(left);
  const gb = grams(right);
  let overlap = 0;
  for (const [g, count] of ga) {
    overlap += Math.min(count, gb.get(g) ?? 0);
  }
  return (2 * overlap) / (left.length - 1 + (right.length - 1));
}
