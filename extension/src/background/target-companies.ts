export interface TargetCompany {
  name: string;
  nameAliases: string[];
  domains: string[];
}

/** US healthcare AI / workflow target companies — single source of truth for queue filtering. */
export const TARGET_COMPANIES: TargetCompany[] = [
  // Primary targets
  { name: "Qventus", nameAliases: ["qventus"], domains: ["qventus.com"] },
  { name: "Memora Health", nameAliases: ["memora health", "memora"], domains: ["memorahealth.com"] },
  { name: "Notable Health", nameAliases: ["notable health", "notable"], domains: ["notablehealth.com"] },
  { name: "Commure", nameAliases: ["commure"], domains: ["commure.com"] },
  { name: "Artisight", nameAliases: ["artisight"], domains: ["artisight.com"] },
  { name: "LeanTaaS", nameAliases: ["leantaas", "lean taas"], domains: ["leantaas.com"] },
  { name: "Clearstep", nameAliases: ["clearstep"], domains: ["clearstep.health"] },
  { name: "Hyro", nameAliases: ["hyro"], domains: ["hyro.ai"] },
  { name: "Syllable", nameAliases: ["syllable"], domains: ["syllable.ai"] },
  { name: "Fabric Health", nameAliases: ["fabric health", "fabric"], domains: ["fabrichealth.com"] },
  { name: "DexCare", nameAliases: ["dexcare"], domains: ["dexcare.com"] },
  { name: "Luma Health", nameAliases: ["luma health", "luma"], domains: ["lumahealth.io"] },
  { name: "Xealth", nameAliases: ["xealth"], domains: ["xealth.io"] },
  { name: "b.well Connected Health", nameAliases: ["bwell", "b well", "b.well"], domains: ["bwell.com"] },
  { name: "Health Recovery Solutions", nameAliases: ["health recovery solutions", "hrs"], domains: ["healthrecoverysolutions.com"] },
  { name: "WellSky", nameAliases: ["wellsky", "well sky"], domains: ["wellsky.com"] },
  { name: "Honey Health", nameAliases: ["honey health", "honey"], domains: ["honeyhealth.ai"] },
  { name: "Sully.ai", nameAliases: ["sully", "sully ai"], domains: ["sully.ai"] },
  { name: "Assort Health", nameAliases: ["assort health", "assort"], domains: ["assorthealth.com"] },
  { name: "Infinitus Systems", nameAliases: ["infinitus systems", "infinitus"], domains: ["infinitus.ai"] },
  { name: "AKASA", nameAliases: ["akasa"], domains: ["akasa.com"] },
  // UW–Madison / Madison-connected
  { name: "EnsoData", nameAliases: ["ensodata", "enso data"], domains: ["ensodata.com"] },
  { name: "AIQ Solutions", nameAliases: ["aiq solutions", "aiq"], domains: ["aiqsolutions.com"] },
  { name: "Propeller Health", nameAliases: ["propeller health", "propeller"], domains: ["propellerhealth.com"] },
  { name: "Voximetry", nameAliases: ["voximetry"], domains: ["voximetry.com"] },
  { name: "Isomark Health", nameAliases: ["isomark health", "isomark"], domains: ["isomark.com"] },
  { name: "Leo Cancer Care", nameAliases: ["leo cancer care", "leo cancer"], domains: ["leocancercare.com"] },
  { name: "Epic Systems", nameAliases: ["epic systems", "epic"], domains: ["epic.com"] },
  { name: "Exact Sciences", nameAliases: ["exact sciences", "exactsciences"], domains: ["exactsciences.com"] },
  { name: "Promega", nameAliases: ["promega"], domains: ["promega.com"] },
  // Care navigation / coordination
  { name: "Solace Health", nameAliases: ["solace health", "solace"], domains: ["solace.health"] },
  { name: "Wellthy", nameAliases: ["wellthy"], domains: ["wellthy.com"] },
  { name: "Included Health", nameAliases: ["included health", "included"], domains: ["includedhealth.com"] },
  { name: "Kouper Health", nameAliases: ["kouper health", "kouper"], domains: ["kouperhealth.com"] },
  { name: "NeuroFlow", nameAliases: ["neuroflow", "neuro flow"], domains: ["neuroflow.com"] },
  { name: "Unite Us", nameAliases: ["unite us", "uniteus"], domains: ["uniteus.com"] },
  { name: "Counsel Health", nameAliases: ["counsel health", "counsel"], domains: ["counselhealth.com"] },
  // Workflow / hospital ops / data
  { name: "PocketHealth", nameAliases: ["pockethealth", "pocket health"], domains: ["pockethealth.com"] },
  { name: "Forcura", nameAliases: ["forcura"], domains: ["forcura.com"] },
  { name: "Kyruus Health", nameAliases: ["kyruus health", "kyruus"], domains: ["kyruushealth.com"] },
  { name: "Health Catalyst", nameAliases: ["health catalyst"], domains: ["healthcatalyst.com"] },
  { name: "Sift Healthcare", nameAliases: ["sift healthcare", "sift"], domains: ["sifthealthcare.com"] },
  { name: "Carta Healthcare", nameAliases: ["carta healthcare", "carta"], domains: ["cartahealthcare.com"] },
  { name: "Pieces Technologies", nameAliases: ["pieces technologies", "pieces tech", "piecestech"], domains: ["piecestech.com"] },
  { name: "Redox", nameAliases: ["redox"], domains: ["redoxengine.com"] },
  // Triage / access
  { name: "K Health", nameAliases: ["k health", "khealth"], domains: ["khealth.com"] },
  { name: "Transcarent", nameAliases: ["transcarent"], domains: ["transcarent.com"] },
  { name: "MeMD", nameAliases: ["memd"], domains: ["memd.me"] },
  // Prior auth / admin
  { name: "Humata Health", nameAliases: ["humata health", "humata"], domains: ["humatahealth.com"] },
  // YC / early-stage
  { name: "Tennr", nameAliases: ["tennr"], domains: ["tennr.com"] },
  { name: "Plenful", nameAliases: ["plenful"], domains: ["plenful.com"] },
  // CDS-adjacent
  { name: "VisualDx", nameAliases: ["visualdx", "visual dx"], domains: ["visualdx.com"] },
  { name: "Isabel Healthcare", nameAliases: ["isabel healthcare", "isabel"], domains: ["isabelhealthcare.com"] },
  { name: "MediSearch", nameAliases: ["medisearch", "medi search"], domains: ["medsearch.ai"] },
  { name: "Keebler Health", nameAliases: ["keebler health", "keebler"], domains: ["keebler.health"] },
  { name: "RareSum", nameAliases: ["raresum", "rare sum"], domains: ["raresum.com"] },
  // AI-native care delivery
  { name: "Carbon Health", nameAliases: ["carbon health", "carbon"], domains: ["carbonhealth.com"] },
  { name: "Cityblock Health", nameAliases: ["cityblock health", "cityblock"], domains: ["cityblock.com"] },
  { name: "Galileo Health", nameAliases: ["galileo health", "galileo"], domains: ["galileohealth.com"] },
  { name: "Privia Health", nameAliases: ["privia health", "privia"], domains: ["priviahealth.com"] },
  { name: "Doctronic", nameAliases: ["doctronic"], domains: ["doctronic.ai"] },
];

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/** Infer company slug from common ATS career URLs (Greenhouse, Lever, Workday, etc.). */
export function inferCompanyFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split("/").filter(Boolean);

    if (host.includes("greenhouse.io") && parts[0]) return parts[0].replace(/-/g, " ");
    if (host.includes("lever.co") && parts[0]) return parts[0].replace(/-/g, " ");
    if (host.includes("myworkdayjobs.com") && parts.length >= 2) return parts[1]!.replace(/-/g, " ");
    if (host.includes("smartrecruiters.com") && parts[0]) return parts[0].replace(/-/g, " ");
    if (host.includes("ashbyhq.com") && parts[0]) return parts[0].replace(/-/g, " ");
    if (host.includes("jobs.lever.co") && parts[0]) return parts[0].replace(/-/g, " ");

    return "";
  } catch {
    return "";
  }
}

function domainMatches(hostname: string, domain: string): boolean {
  if (!hostname || !domain) return false;
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function nameMatches(normalizedHaystack: string, alias: string): boolean {
  const needle = normalizeText(alias);
  if (!needle || needle.length < 2) return false;
  if (normalizedHaystack === needle) return true;
  if (normalizedHaystack.includes(needle)) return true;
  if (needle.includes(normalizedHaystack) && normalizedHaystack.length >= 4) return true;
  const hayTokens = new Set(normalizedHaystack.split(" ").filter(Boolean));
  const needleTokens = needle.split(" ").filter(Boolean);
  if (needleTokens.length > 1 && needleTokens.every((t) => hayTokens.has(t))) return true;
  return false;
}

function matchesTargetCompany(company: string, url: string): TargetCompany | null {
  const hostname = hostnameFromUrl(url);
  const inferred = inferCompanyFromUrl(url);
  const haystack = normalizeText([company, inferred, hostname.replace(/\./g, " ")].filter(Boolean).join(" "));

  for (const target of TARGET_COMPANIES) {
    for (const domain of target.domains) {
      if (domainMatches(hostname, domain)) return target;
    }
    for (const alias of [target.name, ...target.nameAliases]) {
      if (nameMatches(haystack, alias)) return target;
    }
    for (const domain of target.domains) {
      const slug = domain.split(".")[0] ?? "";
      if (slug.length >= 4 && (haystack.includes(slug) || hostname.includes(slug))) return target;
    }
  }
  return null;
}

export function isTargetCompany(candidate: { company: string; url: string }): boolean {
  return matchesTargetCompany(candidate.company, candidate.url) !== null;
}

export function resolveTargetCompany(candidate: { company: string; url: string }): TargetCompany | null {
  return matchesTargetCompany(candidate.company, candidate.url);
}
