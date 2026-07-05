import { isTargetCompany } from "./target-companies";

/** US location signals for queue pre-filtering. */
const US_HINT =
  /remote.*usa|remote.*united states|united states|usa|u\.s\.|,\s*[a-z]{2}\b|new york|san francisco|boston|chicago|austin|seattle|madison|overland park|san diego|wisconsin|california|texas|washington|atlanta|denver|miami|philadelphia|pittsburgh|minneapolis|portland|nashville|charlotte|raleigh|remote in usa/i;

const NON_US =
  /canada|united kingdom|india|singapore|germany|france|australia|\buk\b|britain|ontario|quebec|british columbia|vancouver, bc|markham, on|ho chi minh|vietnam|bangladesh|mexico city|toronto|montreal|london, uk|dublin, ireland|berlin|paris|amsterdam|sydney|melbourne|hyderabad|bangalore|mumbai|tokyo|seoul|china|beijing|shanghai/i;

/** Healthcare / life-sciences / clinical AI role signals (broad pull, then filter). */
export const HEALTHCARE_SIGNAL_RE =
  /\b(health|healthcare|health care|clinical|medical|medicine|hospital|patient|physician|provider|ehr|emr|fhir|hipaa|pharma|biotech|life sciences|diagnostic|therapeutic|oncology|genomics|bioinformatics|prior auth|revenue cycle|rcm|cdss|cds|clinical decision|care navigation|care coordination|telehealth|telemedicine|ambient|scribe|pathology|radiology|nursing|pharmacy|medtech|fda|hipaa|workflow automation|health tech|healthtech|digital health|medical device|surgical|biomedical|informatics)\b/i;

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
  url?: string;
}): boolean {
  const blob = `${candidate.company} ${candidate.role} ${candidate.url ?? ""}`;
  return HEALTHCARE_SIGNAL_RE.test(blob);
}

export function isHealthcareCandidate(candidate: {
  company: string;
  role: string;
  url: string;
}): boolean {
  return isTargetCompany(candidate) || hasHealthcareSignal(candidate);
}
