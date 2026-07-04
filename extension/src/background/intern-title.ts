/** Match internship / early-career role titles without false positives like "International" or "Discovery Campus". */
export const INTERN_TITLE_RE =
  /\b(intern(ship)?s?|co-?ops?|new grads?|entry[- ]level|early career|undergrad(uate)?s?)\b/i;

export const NON_US_TITLE_RE =
  /bangladesh|canada|united kingdom|india|singapore|germany|france|australia|\buk\b|remote - india|remote - canada|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam/i;

export function isInternTitle(title: string): boolean {
  return INTERN_TITLE_RE.test(title) && !NON_US_TITLE_RE.test(title);
}
