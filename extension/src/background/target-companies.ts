export interface TargetCompany {
  name: string;
  nameAliases: string[];
  domains: string[];
}

/** US healthcare AI / workflow target companies — single source of truth for queue filtering. */
export const TARGET_COMPANIES: TargetCompany[] = [
  // Primary targets
  { name: "Qventus", nameAliases: ["qventus"], domains: ["qventus.com"] },
  { name: "Memora Health", nameAliases: ["memora health", "memorahealth"], domains: ["memorahealth.com"] },
  { name: "Notable Health", nameAliases: ["notable health", "notablehealth"], domains: ["notablehealth.com"] },
  { name: "Commure", nameAliases: ["commure"], domains: ["commure.com"] },
  { name: "Artisight", nameAliases: ["artisight"], domains: ["artisight.com"] },
  { name: "LeanTaaS", nameAliases: ["leantaas", "lean taas"], domains: ["leantaas.com"] },
  { name: "Clearstep", nameAliases: ["clearstep"], domains: ["clearstep.health"] },
  { name: "Hyro", nameAliases: ["hyro"], domains: ["hyro.ai"] },
  { name: "Syllable", nameAliases: ["syllable"], domains: ["syllable.ai"] },
  { name: "Fabric Health", nameAliases: ["fabric health", "fabrichealth"], domains: ["fabrichealth.com"] },
  { name: "DexCare", nameAliases: ["dexcare"], domains: ["dexcare.com"] },
  { name: "Luma Health", nameAliases: ["luma health", "lumahealth"], domains: ["lumahealth.io"] },
  { name: "Xealth", nameAliases: ["xealth"], domains: ["xealth.io"] },
  { name: "b.well Connected Health", nameAliases: ["bwell connected health", "b well connected health", "bwell"], domains: ["bwell.com"] },
  { name: "Health Recovery Solutions", nameAliases: ["health recovery solutions", "healthrecoverysolutions"], domains: ["healthrecoverysolutions.com"] },
  { name: "WellSky", nameAliases: ["wellsky", "well sky"], domains: ["wellsky.com"] },
  { name: "Honey Health", nameAliases: ["honey health", "honeyhealth"], domains: ["honeyhealth.ai"] },
  { name: "Sully.ai", nameAliases: ["sully ai", "sullyai"], domains: ["sully.ai"] },
  { name: "Assort Health", nameAliases: ["assort health", "assorthealth"], domains: ["assorthealth.com"] },
  { name: "Infinitus Systems", nameAliases: ["infinitus systems", "infinitus"], domains: ["infinitus.ai"] },
  { name: "AKASA", nameAliases: ["akasa"], domains: ["akasa.com"] },
  // UW–Madison / Madison-connected
  { name: "EnsoData", nameAliases: ["ensodata", "enso data"], domains: ["ensodata.com"] },
  { name: "AIQ Solutions", nameAliases: ["aiq solutions", "aiqsolutions"], domains: ["aiqsolutions.com"] },
  { name: "Propeller Health", nameAliases: ["propeller health", "propellerhealth"], domains: ["propellerhealth.com"] },
  { name: "Voximetry", nameAliases: ["voximetry"], domains: ["voximetry.com"] },
  { name: "Isomark Health", nameAliases: ["isomark health", "isomark"], domains: ["isomark.com"] },
  { name: "Leo Cancer Care", nameAliases: ["leo cancer care", "leocancercare"], domains: ["leocancercare.com"] },
  { name: "Epic Systems", nameAliases: ["epic systems"], domains: ["epic.com"] },
  { name: "Exact Sciences", nameAliases: ["exact sciences", "exactsciences"], domains: ["exactsciences.com"] },
  { name: "Promega", nameAliases: ["promega"], domains: ["promega.com"] },
  // Care navigation / coordination
  { name: "Solace Health", nameAliases: ["solace health", "solacehealth"], domains: ["solace.health"] },
  { name: "Wellthy", nameAliases: ["wellthy"], domains: ["wellthy.com"] },
  { name: "Included Health", nameAliases: ["included health", "includedhealth"], domains: ["includedhealth.com"] },
  { name: "Kouper Health", nameAliases: ["kouper health", "kouperhealth"], domains: ["kouperhealth.com"] },
  { name: "NeuroFlow", nameAliases: ["neuroflow", "neuro flow"], domains: ["neuroflow.com"] },
  { name: "Unite Us", nameAliases: ["unite us", "uniteus"], domains: ["uniteus.com"] },
  { name: "Counsel Health", nameAliases: ["counsel health", "counselhealth"], domains: ["counselhealth.com"] },
  // Workflow / hospital ops / data
  { name: "PocketHealth", nameAliases: ["pockethealth", "pocket health"], domains: ["pockethealth.com"] },
  { name: "Forcura", nameAliases: ["forcura"], domains: ["forcura.com"] },
  { name: "Kyruus Health", nameAliases: ["kyruus health", "kyruushealth"], domains: ["kyruushealth.com"] },
  { name: "Health Catalyst", nameAliases: ["health catalyst", "healthcatalyst"], domains: ["healthcatalyst.com"] },
  { name: "Sift Healthcare", nameAliases: ["sift healthcare", "sifthealthcare"], domains: ["sifthealthcare.com"] },
  { name: "Carta Healthcare", nameAliases: ["carta healthcare", "cartahealthcare"], domains: ["cartahealthcare.com"] },
  { name: "Pieces Technologies", nameAliases: ["pieces technologies", "pieces tech", "piecestech"], domains: ["piecestech.com"] },
  { name: "Redox", nameAliases: ["redox"], domains: ["redoxengine.com"] },
  // Triage / access
  { name: "K Health", nameAliases: ["k health", "khealth"], domains: ["khealth.com"] },
  { name: "Transcarent", nameAliases: ["transcarent"], domains: ["transcarent.com"] },
  { name: "MeMD", nameAliases: ["memd"], domains: ["memd.me"] },
  // Prior auth / admin
  { name: "Humata Health", nameAliases: ["humata health", "humatahealth"], domains: ["humatahealth.com"] },
  // YC / early-stage
  { name: "Tennr", nameAliases: ["tennr"], domains: ["tennr.com"] },
  { name: "Plenful", nameAliases: ["plenful"], domains: ["plenful.com"] },
  // CDS-adjacent
  { name: "VisualDx", nameAliases: ["visualdx", "visual dx"], domains: ["visualdx.com"] },
  { name: "Isabel Healthcare", nameAliases: ["isabel healthcare", "isabelhealthcare"], domains: ["isabelhealthcare.com"] },
  { name: "MediSearch", nameAliases: ["medisearch", "medsearch"], domains: ["medsearch.ai"] },
  { name: "Keebler Health", nameAliases: ["keebler health", "keeblerhealth"], domains: ["keebler.health"] },
  { name: "RareSum", nameAliases: ["raresum", "rare sum"], domains: ["raresum.com"] },
  // AI-native care delivery
  { name: "Carbon Health", nameAliases: ["carbon health", "carbonhealth"], domains: ["carbonhealth.com"] },
  { name: "Cityblock Health", nameAliases: ["cityblock health", "cityblockhealth"], domains: ["cityblock.com"] },
  { name: "Galileo Health", nameAliases: ["galileo health", "galileohealth"], domains: ["galileohealth.com"] },
  { name: "Privia Health", nameAliases: ["privia health", "priviahealth"], domains: ["priviahealth.com"] },
  { name: "Doctronic", nameAliases: ["doctronic"], domains: ["doctronic.ai"] },
  // Ambient / documentation AI
  { name: "Abridge", nameAliases: ["abridge"], domains: ["abridge.com"] },
  { name: "Ambience Healthcare", nameAliases: ["ambience healthcare", "ambiencehealthcare"], domains: ["ambiencehealthcare.com"] },
  { name: "Suki AI", nameAliases: ["suki ai", "suki"], domains: ["suki.ai"] },
  { name: "DeepScribe", nameAliases: ["deepscribe"], domains: ["deepscribe.ai"] },
  { name: "Freed", nameAliases: ["freed", "getfreed"], domains: ["getfreed.ai"] },
  { name: "Hippocratic AI", nameAliases: ["hippocratic ai", "hippocraticai"], domains: ["hippocraticai.com"] },
  // Imaging / pathology / oncology
  { name: "Tempus", nameAliases: ["tempus"], domains: ["tempus.com"] },
  { name: "Flatiron Health", nameAliases: ["flatiron health", "flatironhealth"], domains: ["flatironhealth.com"] },
  { name: "PathAI", nameAliases: ["pathai"], domains: ["pathai.com"] },
  { name: "Viz.ai", nameAliases: ["viz ai", "vizai"], domains: ["viz.ai"] },
  { name: "Aidoc", nameAliases: ["aidoc"], domains: ["aidoc.com"] },
  { name: "Rad AI", nameAliases: ["rad ai", "radai"], domains: ["radai.com"] },
  { name: "Color Health", nameAliases: ["color health", "color"], domains: ["color.com"] },
  { name: "Veracyte", nameAliases: ["veracyte"], domains: ["veracyte.com"] },
  { name: "Guardant Health", nameAliases: ["guardant health", "guardanthealth"], domains: ["guardanthealth.com"] },
  { name: "Natera", nameAliases: ["natera"], domains: ["natera.com"] },
  { name: "Dexcom", nameAliases: ["dexcom"], domains: ["dexcom.com"] },
  { name: "Insulet", nameAliases: ["insulet"], domains: ["insulet.com"] },
  { name: "Illumina", nameAliases: ["illumina"], domains: ["illumina.com"] },
  { name: "Abbott", nameAliases: ["abbott"], domains: ["abbott.com"] },
  { name: "Medtronic", nameAliases: ["medtronic"], domains: ["medtronic.com"] },
  // RCM / prior auth
  { name: "Cohere Health", nameAliases: ["cohere health", "coherehealth"], domains: ["coherehealth.com"] },
  { name: "Waystar", nameAliases: ["waystar"], domains: ["waystar.com"] },
  // YC healthcare (expanded)
  { name: "Prosper Health", nameAliases: ["prosper health", "prosper"], domains: ["prosper.ai"] },
  { name: "Plena Health", nameAliases: ["plena health", "plenahealth"], domains: ["plenahealth.ai"] },
  { name: "Contour Health", nameAliases: ["contour health", "contour"], domains: ["contour.health"] },
  { name: "OpenEvidence", nameAliases: ["openevidence"], domains: ["openevidence.com"] },
  { name: "Regard", nameAliases: ["regard"], domains: ["regard.com"] },
  { name: "Navina", nameAliases: ["navina"], domains: ["navina.ai"] },
  { name: "Glass Health", nameAliases: ["glass health", "glass"], domains: ["glass.health"] },
  // Big tech health orgs
  { name: "Google Health", nameAliases: ["google health", "google"], domains: ["google.com", "careers.google.com"] },
  { name: "Meta", nameAliases: ["meta", "facebook"], domains: ["meta.com", "metacareers.com"] },
  { name: "NVIDIA", nameAliases: ["nvidia"], domains: ["nvidia.com"] },
  { name: "Microsoft", nameAliases: ["microsoft"], domains: ["microsoft.com", "careers.microsoft.com"] },
  { name: "Amazon", nameAliases: ["amazon", "aws"], domains: ["amazon.jobs", "amazon.com"] },
];

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function compactKey(text: string): string {
  return normalizeText(text).replace(/\s+/g, "");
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

function tokensPrefixMatch(companyTokens: string[], aliasTokens: string[]): boolean {
  if (!aliasTokens.length || aliasTokens.length > companyTokens.length) return false;
  return aliasTokens.every((token, index) => companyTokens[index] === token);
}

function companyFieldMatches(company: string, target: TargetCompany): boolean {
  const normalizedCompany = normalizeText(company);
  const compactCompany = compactKey(company);
  if (!normalizedCompany && !compactCompany) return false;

  for (const alias of [target.name, ...target.nameAliases]) {
    const normalizedAlias = normalizeText(alias);
    const compactAlias = compactKey(alias);
    if (!normalizedAlias) continue;

    if (normalizedCompany === normalizedAlias || compactCompany === compactAlias) return true;
    if (normalizedCompany.startsWith(`${normalizedAlias} `)) return true;

    const companyTokens = normalizedCompany.split(" ").filter(Boolean);
    const aliasTokens = normalizedAlias.split(" ").filter(Boolean);
    if (tokensPrefixMatch(companyTokens, aliasTokens)) return true;
  }

  return false;
}

function atsSlugMatches(url: string, target: TargetCompany): boolean {
  const slug = compactKey(inferCompanyFromUrl(url));
  if (!slug || slug.length < 4) return false;

  for (const alias of [target.name, ...target.nameAliases]) {
    const compactAlias = compactKey(alias);
    if (slug === compactAlias) return true;
  }
  return false;
}

function matchesTargetCompany(company: string, url: string): TargetCompany | null {
  const hostname = hostnameFromUrl(url);

  for (const target of TARGET_COMPANIES) {
    for (const domain of target.domains) {
      if (domainMatches(hostname, domain)) return target;
    }
    if (companyFieldMatches(company, target)) return target;
    if (atsSlugMatches(url, target)) return target;
  }
  return null;
}

export function isTargetCompany(candidate: { company: string; url: string }): boolean {
  return matchesTargetCompany(candidate.company, candidate.url) !== null;
}

export function resolveTargetCompany(candidate: { company: string; url: string }): TargetCompany | null {
  return matchesTargetCompany(candidate.company, candidate.url);
}
