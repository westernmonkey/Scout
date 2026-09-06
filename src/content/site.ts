import type { AtsPlatform } from "../core/types";
import { ATS_HOST_PATTERNS } from "../config";

export function detectAts(url: string): AtsPlatform {
  const u = url.toLowerCase();
  if (/[?&]gh_jid=|[?&]gh_src=/.test(u)) return "greenhouse";
  if (/[?&]paycor/i.test(u)) return "paycor";

  for (const entry of ATS_HOST_PATTERNS) {
    if (entry.hostRe.test(u)) return entry.ats as AtsPlatform;
  }
  return "generic";
}

export function atsFrameRegex(): RegExp {
  const parts = ATS_HOST_PATTERNS.filter((e) => e.frameRe).map((e) => e.frameRe!.source);
  return new RegExp(parts.join("|"), "i");
}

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
  return title.split("|")[0]?.trim() || "Unknown Company";
}

export function extractRoleTitle(): string {
  const h1 = document.querySelector("h1")?.textContent?.trim();
  if (h1) return h1;
  return document.title.split("|")[0]?.trim() || "Unknown Role";
}
