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

/** Sources that are already healthcare-curated upstream. */
const HEALTHCARE_FEED_SOURCES = new Set<RawQueueCandidate["source"]>(["ziprecruiter", "speedyapply-ai"]);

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

/** Lower = higher priority in the built queue. */
export function healthcarePriority(candidate: RawQueueCandidate): number {
  if (candidate.source === "ziprecruiter") return 0;
  if (candidate.source === "ats") return 1;
  if (candidate.source === "speedyapply-ai") return 2;
  if (isTargetCompany(candidate)) return 3;
  if (hasHealthcareSignal(candidate)) return 4;
  return 5;
}

export function sortByHealthcarePriority(candidates: RawQueueCandidate[]): RawQueueCandidate[] {
  return [...candidates].sort((a, b) => healthcarePriority(a) - healthcarePriority(b));
}
