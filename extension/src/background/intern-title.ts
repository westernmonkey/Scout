/** Match internship / early-career role titles without false positives like "International" or "Discovery Campus". */
export const INTERN_TITLE_RE =
  /\b(intern(ship)?s?|co-?ops?|new grads?|entry[- ]level|early career|undergrad(uate)?s?)\b/i;

export const NON_US_TITLE_RE =
  /bangladesh|canada|united kingdom|india|singapore|germany|france|australia|\buk\b|remote - india|remote - canada|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam/i;

/** PhD / doctoral / postdoc openings — not undergrad SWE internships. */
export const PHD_OPENING_RE =
  /\b(ph\.?\s*d\.?s?|phd|doctoral|doctorate|postdoc|post-doc|postdoctoral|dissertation|thesis fellow|graduate research assistant|gra\b|doctoral student|phd student|phd program|doctoral program|phd candidate|doctoral candidate|phd fellow|doctoral fellow|research doctorate)\b/i;

/** Exclude pure research / lab / fellowship programs (not product SWE internships). */
export const RESEARCH_PROGRAM_RE =
  /\b(research scientist|research intern|ph\.?d intern|doctoral intern|postdoc|post-doc|fellowship program|summer research|university research|lab(oratory)? intern|research program|r&d laboratory|research fellow|research associate|graduate researcher|visiting scientist|scientist[,\s]+research)\b/i;

export function isPhdOpening(title: string): boolean {
  return PHD_OPENING_RE.test(title) || RESEARCH_PROGRAM_RE.test(title);
}

export function isInternTitle(title: string): boolean {
  return (
    INTERN_TITLE_RE.test(title) &&
    !NON_US_TITLE_RE.test(title) &&
    !isPhdOpening(title)
  );
}
