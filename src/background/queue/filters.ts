/** Internship title helpers used when building the queue. */

const INTERN_TITLE_RE =
  /\b(intern(ship)?s?|co-?ops?|new grads?|entry[- ]level|early career|undergrad(uate)?s?)\b/i;

const NON_US_TITLE_RE =
  /bangladesh|canada|united kingdom|india|singapore|germany|france|australia|\buk\b|remote - india|remote - canada|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam/i;

const PHD_OPENING_RE =
  /\b(ph\.?\s*d\.?s?|phd|doctoral|doctorate|postdoc|post-doc|postdoctoral|dissertation|thesis fellow|graduate research assistant|gra\b|doctoral student|phd student|phd program|doctoral program|phd candidate|doctoral candidate|phd fellow|doctoral fellow|research doctorate)\b/i;

const RESEARCH_PROGRAM_RE =
  /\b(research scientist|research intern|ph\.?d intern|doctoral intern|postdoc|post-doc|fellowship program|summer research|university research|lab(oratory)? intern|research program|r&d laboratory|research fellow|research associate|graduate researcher|visiting scientist)\b/i;

const US_HINT =
  /remote.*usa|remote.*united states|united states|usa|u\.s\.|,\s*[a-z]{2}\b|new york|san francisco|boston|chicago|austin|seattle|madison|wisconsin|california|texas|washington|atlanta|denver|miami|philadelphia|pittsburgh|minneapolis|portland|nashville|charlotte|raleigh|remote in usa/i;

const NON_US_LOCATION =
  /canada|united kingdom|india|singapore|germany|france|australia|\buk\b|britain|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam|bangladesh|mexico city|toronto|montreal|london, uk|dublin, ireland|berlin|paris|amsterdam|sydney|melbourne|hyderabad|bangalore|mumbai|tokyo|seoul|china|beijing|shanghai/i;

export function isPhdOpening(title: string): boolean {
  return PHD_OPENING_RE.test(title) || RESEARCH_PROGRAM_RE.test(title);
}

export function isInternTitle(title: string): boolean {
  return INTERN_TITLE_RE.test(title) && !NON_US_TITLE_RE.test(title) && !isPhdOpening(title);
}

export function isUsLocation(locations: string[] | string | undefined): boolean {
  if (!locations) return true;
  const joined = Array.isArray(locations) ? locations.join(" ; ") : locations;
  if (!joined.trim()) return true;
  if (NON_US_LOCATION.test(joined)) return false;
  return US_HINT.test(joined) || !NON_US_LOCATION.test(joined);
}

export function matchesKeywords(text: string, include: string[], exclude: string[]): boolean {
  const hay = text.toLowerCase();
  for (const word of exclude) {
    const w = word.trim().toLowerCase();
    if (w && hay.includes(w)) return false;
  }
  if (!include.length) return true;
  return include.some((word) => {
    const w = word.trim().toLowerCase();
    return w && hay.includes(w);
  });
}
