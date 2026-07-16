import type { AtsPlatform } from "@shared/types";

export function detectAts(url: string): AtsPlatform {
  const u = url.toLowerCase();
  if (u.includes("greenhouse.io") || u.includes("boards.greenhouse") || /[?&]gh_jid=|[?&]gh_src=/.test(u)) {
    return "greenhouse";
  }
  if (u.includes("jobs.lever.co") || u.includes("lever.co")) return "lever";
  if (u.includes("myworkdayjobs.com") || u.includes("workday.com")) return "workday";
  if (u.includes("icims.com")) return "icims";
  if (u.includes("taleo.net")) return "taleo";
  if (u.includes("smartrecruiters.com")) return "smartrecruiters";
  if (u.includes("bamboohr.com")) return "bamboohr";
  if (u.includes("linkedin.com/jobs")) return "linkedin";
  if (u.includes("indeed.com")) return "indeed";
  if (
    u.includes("recruitingbypaycor.com") ||
    u.includes("applytojob.com") ||
    u.includes("paycor.com/recruit") ||
    /[?&]paycor/i.test(u)
  ) {
    return "paycor";
  }
  return "generic";
}

/** Paycor-hosted or white-label apply flows (Clinical Ink-style career pages). */
export function pageLooksLikePaycor(): boolean {
  if (typeof document === "undefined") return false;
  const body = document.body?.textContent?.toLowerCase() || "";
  if (/powered by\s*paycor|recruitingbypaycor|apply with a resume/i.test(body)) return true;
  return Boolean(
    document.querySelector(
      "#gnewtonForm, #gnewtonResumeFormTable, #gnewtonIframe, form[action*='ApplyJob'], form[action*='SubmitResume'], form[action*='paycor'], form[action*='applytojob'], iframe[src*='paycor'], iframe[src*='recruitingbypaycor']",
    ),
  );
}

/** Greenhouse may be embedded on a company careers site (e.g. Veracyte + grnhse_iframe). */
export function pageLooksLikeGreenhouseEmbed(): boolean {
  if (typeof document === "undefined") return false;
  if (/[?&]gh_jid=|[?&]gh_src=/i.test(location.href)) return true;
  return Boolean(
    document.querySelector(
      "#grnhse_app, #grnhse_iframe, iframe#grnhse_iframe, iframe[src*='greenhouse'], form#application_form, form[action*='greenhouse'], #application_form",
    ),
  );
}

export function extractJobDescription(): string {
  const selectors = [
    "[data-qa='job-description']",
    ".job-description",
    "#job-description",
    "[class*='description']",
    "main article",
    "main",
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el?.textContent && el.textContent.trim().length > 120) {
      return el.textContent.trim().slice(0, 4000);
    }
  }
  const paragraphs = [...document.querySelectorAll("p")]
    .map((p) => p.textContent?.trim() || "")
    .filter((t) => t.length > 40);
  return paragraphs.slice(0, 8).join("\n").slice(0, 4000);
}

export function extractCompanyName(): string {
  const og = document.querySelector("meta[property='og:site_name']")?.getAttribute("content");
  if (og) return og;
  const title = document.title || "";
  const at = title.split("|")[0]?.trim();
  return at || "Unknown Company";
}

export function extractRoleTitle(): string {
  const h1 = document.querySelector("h1")?.textContent?.trim();
  if (h1) return h1;
  return document.title.split("|")[0]?.trim() || "Unknown Role";
}
