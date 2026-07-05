/** Known ATS board slugs per canonical target company name (verified by probing). */
export interface AtsBoardConfig {
  greenhouse?: string;
  lever?: string;
  ashby?: string;
  smartrecruiters?: string;
  workable?: string;
  wellfound?: string;
  icims?: { tenant: string };
  bamboohr?: string;
  workday?: { tenant: string; wdInstance: string; site: string };
}

export const ATS_BOARD_SLUGS: Record<string, AtsBoardConfig> = {
  Qventus: { greenhouse: "qventus" },
  "Notable Health": { ashby: "notable" },
  Commure: { ashby: "commure" },
  Artisight: { greenhouse: "artisight" },
  LeanTaaS: { lever: "leantaas" },
  "Luma Health": { greenhouse: "lumahealth" },
  Xealth: { greenhouse: "xealth" },
  "Health Recovery Solutions": { greenhouse: "healthrecoverysolutions" },
  "Assort Health": { ashby: "assorthealth" },
  "Infinitus Systems": { ashby: "infinitus" },
  AKASA: { ashby: "akasa" },
  Tennr: { ashby: "tennr" },
  "Humata Health": { ashby: "humatahealth" },
  "Solace Health": { ashby: "solace" },
  Wellthy: { greenhouse: "wellthy" },
  "Included Health": { lever: "includedhealth" },
  "Unite Us": { greenhouse: "uniteus" },
  "Counsel Health": { ashby: "counsel" },
  "Sift Healthcare": { greenhouse: "sifthealthcare" },
  "Carta Healthcare": { greenhouse: "cartahealthcare" },
  Redox: { lever: "redoxengine" },
  "Carbon Health": { greenhouse: "carbon" },
  "Galileo Health": { greenhouse: "galileo" },
  Doctronic: { ashby: "doctronic" },
  DexCare: { lever: "dexcarehealth" },
  "Exact Sciences": {
    workday: { tenant: "exactsciences", wdInstance: "wd1", site: "Exact_Sciences" },
  },
  WellSky: {
    workday: { tenant: "wellsky", wdInstance: "wd1", site: "WellSkyCareers" },
  },
  Promega: {
    workday: { tenant: "promega", wdInstance: "wd5", site: "Promega_External" },
  },
  "Health Catalyst": {
    workday: { tenant: "healthcatalyst", wdInstance: "wd5", site: "healthcatalyst" },
  },
  "Privia Health": {
    workday: { tenant: "priviahealth", wdInstance: "wd1", site: "PriviaHealth" },
  },
  Abridge: { ashby: "abridge" },
  "Ambience Healthcare": { ashby: "ambiencehealthcare" },
  "Suki AI": { greenhouse: "suki" },
  Freed: { ashby: "freed" },
  "Flatiron Health": { greenhouse: "flatironhealth" },
  PathAI: { greenhouse: "pathai" },
  "Rad AI": { ashby: "radai" },
  Veracyte: { greenhouse: "veracyte" },
  Natera: { greenhouse: "natera" },
  "Cohere Health": { greenhouse: "coherehealth" },
  "Prosper Health": { greenhouse: "prosperhealth" },
  OpenEvidence: { ashby: "openevidence" },
  Regard: { ashby: "regard" },
};

/** Career page paths to probe when no ATS slug is known. */
export const CAREERS_PAGE_PATHS = ["/careers", "/jobs", "/company/careers", "/about/careers"];
