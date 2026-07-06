import type { RawQueueCandidate } from "@shared/types";
import { isTargetCompany } from "./target-companies";

/** US location signals for queue pre-filtering. */
const US_HINT =
  /remote.*usa|remote.*united states|united states|usa|u\.s\.|,\s*[a-z]{2}\b|new york|san francisco|boston|chicago|austin|seattle|madison|overland park|san diego|wisconsin|california|texas|washington|atlanta|denver|miami|philadelphia|pittsburgh|minneapolis|portland|nashville|charlotte|raleigh|remote in usa/i;

const NON_US =
  /canada|united kingdom|india|singapore|germany|france|australia|\buk\b|britain|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam|bangladesh|mexico city|toronto|montreal|london, uk|dublin, ireland|berlin|paris|amsterdam|sydney|melbourne|hyderabad|bangalore|mumbai|tokyo|seoul|china|beijing|shanghai/i;

/** Healthcare / life-sciences / clinical AI role signals. */
export const HEALTHCARE_SIGNAL_RE =
  /\b(health|healthcare|health care|clinical|medical|medicine|hospital|patient|physician|provider|ehr|emr|fhir|hipaa|pharma|biotech|life sciences|diagnostic|therapeutic|oncology|genomics|bioinformatics|prior auth|revenue cycle|rcm|cdss|cds|clinical decision|care navigation|care coordination|telehealth|telemedicine|ambient|scribe|pathology|radiology|nursing|pharmacy|medtech|fda|workflow automation|health tech|healthtech|digital health|medical device|surgical|biomedical|informatics|care delivery|payer|claims|utilization management)\b/i;

/** Product Management / PM role signals. */
export const PRODUCT_ROLE_RE =
  /\b(product manage|product mgmt|pm intern|product intern|apm|associate product|product analyst|product strateg|product ops|product operations|product owner|product lead|product design|ux research|user research|growth product|platform product|technical product|tpm|technical program)\b/i;

/** SWE / Engineering role signals. */
export const SWE_ROLE_RE =
  /\b(software engineer|swe|software develop|frontend|front-end|backend|back-end|full stack|fullstack|mobile engineer|ios engineer|android engineer|devops|sre|site reliability|platform engineer|infrastructure engineer|data engineer|ml engineer|machine learning engineer|systems engineer)\b/i;

/** Data / business analyst role signals (deprioritized in queue). */
export const DATA_ANALYST_RE =
  /\b(data analyst|business analyst|analytics intern|bi analyst|business intelligence|data science intern|reporting analyst|insights analyst|research analyst)\b/i;

/** Sources that are already healthcare-curated upstream. */
const HEALTHCARE_FEED_SOURCES = new Set<RawQueueCandidate["source"]>(["ziprecruiter", "speedyapply-ai"]);

/** Product Management focused feed sources. */
const PM_FEED_SOURCES = new Set<RawQueueCandidate["source"]>(["jobright-pm"]);

export function isUsLocation(locations: string[] | string | undefined): boolean {
  if (!locations) return true;
  const joined = Array.isArray(locations) ? locations.join(" ; ") : locations;
  if (!joined.trim()) return true;
  if (NON_US.test(joined)) return false;
  return US_HINT.test(joined) || !NON_US.test(joined);
}

export function hasHealthcareSignal(candidate: {
  company: string;
  role: string;
}): boolean {
  const blob = `${candidate.company} ${candidate.role}`;
  return HEALTHCARE_SIGNAL_RE.test(blob);
}

export function isProductRole(candidate: { role: string }): boolean {
  return PRODUCT_ROLE_RE.test(candidate.role);
}

export function isSweRole(candidate: { role: string }): boolean {
  return SWE_ROLE_RE.test(candidate.role) && !PRODUCT_ROLE_RE.test(candidate.role);
}

export function isDataAnalystRole(candidate: { role: string }): boolean {
  return DATA_ANALYST_RE.test(candidate.role) && !PRODUCT_ROLE_RE.test(candidate.role);
}

export function isHealthcareCandidate(candidate: {
  company: string;
  role: string;
  url: string;
  source?: RawQueueCandidate["source"];
}): boolean {
  if (candidate.source && HEALTHCARE_FEED_SOURCES.has(candidate.source)) return true;
  if (isTargetCompany(candidate)) return true;
  return hasHealthcareSignal(candidate);
}

/**
 * Priority tiers (lower = higher priority):
 * 0: Product @ Healthtech (target companies or healthcare signal)
 * 1: PM feed + Healthtech + actual PM role
 * 2: PM feed + actual PM role
 * 3: Product @ Healthcare feeds (ziprecruiter, speedyapply-ai)
 * 4: SWE @ Healthtech target companies
 * 5: SWE @ Healthcare feeds
 * 6: Product anywhere else
 * 7: SWE @ companies with healthcare signal
 * 8: Other roles
 * 9: Data analyst roles (deprioritized)
 */
export function healthcarePriority(candidate: RawQueueCandidate): number {
  const isProduct = isProductRole(candidate);
  const isSwe = isSweRole(candidate);
  const isDataAnalyst = isDataAnalystRole(candidate);
  const isHealthcareFeed = candidate.source && HEALTHCARE_FEED_SOURCES.has(candidate.source);
  const isPmFeed = candidate.source && PM_FEED_SOURCES.has(candidate.source);
  const isTarget = isTargetCompany(candidate);
  const hasHealthcare = hasHealthcareSignal(candidate);

  // Product @ Healthtech = top priority
  if (isProduct && (isTarget || hasHealthcare)) return 0;
  if (isPmFeed && isProduct && hasHealthcare) return 1;
  if (isPmFeed && isProduct) return 2;
  if (isProduct && isHealthcareFeed) return 3;

  // SWE @ Healthtech = second tier
  if (isSwe && isTarget) return 4;
  if (isSwe && isHealthcareFeed) return 5;

  // Product anywhere = third tier
  if (isProduct) return 6;

  // SWE with healthcare signal = fourth tier
  if (isSwe && hasHealthcare) return 7;

  // Data analyst roles sink to bottom unless at a healthtech target company
  if (isDataAnalyst && !isTarget) return 9;

  return 8;
}

export function sortByHealthcarePriority(candidates: RawQueueCandidate[]): RawQueueCandidate[] {
  return [...candidates].sort((a, b) => healthcarePriority(a) - healthcarePriority(b));
}
