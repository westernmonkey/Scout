import type { ExtensionMessage } from "@shared/messages";
import { buildMatches } from "@shared/matcher";
import type { FillPlan } from "@shared/types";
import { detectFields } from "./detector";
import { executeFillPlan, observeFormChanges } from "./filler";
import { detectAts, extractCompanyName, extractJobDescription, extractRoleTitle } from "./site-utils";

let lastPlan: FillPlan | null = null;

function buildPlan(
  fields: ReturnType<typeof detectFields>["fields"],
  ats: FillPlan["ats"],
  profile: Awaited<ReturnType<typeof import("../lib/storage").getProfile>>,
  learnedPatterns: Awaited<ReturnType<typeof import("../lib/storage").getLearnedPatterns>> = [],
): FillPlan {
  const { matched, unmatched, review } = buildMatches(fields, profile, learnedPatterns);
  return {
    ats,
    matched,
    unmatched,
    review,
    timestamp: new Date().toISOString(),
  };
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "PING") {
        sendResponse({ ok: true, version: "0.1.0" });
        return;
      }

      if (message.type === "DETECT_FIELDS") {
        const { fields, ats } = detectFields(location.href);
        sendResponse({ fields, ats });
        return;
      }

      if (message.type === "BUILD_FILL_PLAN") {
        const payload = message.payload as { fields?: ReturnType<typeof detectFields>["fields"]; ats?: FillPlan["ats"] };
        const { getProfile, getLearnedPatterns } = await import("../lib/storage");
        const profile = await getProfile();
        const learnedPatterns = await getLearnedPatterns();
        const fields = payload?.fields ?? detectFields(location.href).fields;
        const ats = payload?.ats ?? detectAts(location.href);
        lastPlan = buildPlan(fields, ats, profile, learnedPatterns);
        sendResponse({ plan: lastPlan });
        return;
      }

      if (message.type === "EXECUTE_FILL") {
        const payload = message.payload as { plan?: FillPlan };
        const plan = payload?.plan ?? lastPlan;
        if (!plan) throw new Error("no fill plan available");
        const { getResumeFile, logApplication } = await import("../lib/storage");
        const result = await executeFillPlan(plan, await getResumeFile());
        await logApplication({
          company: extractCompanyName(),
          role: extractRoleTitle(),
          jobUrl: location.href,
          ats: plan.ats,
          status: result.failed ? "partial" : result.review ? "review_needed" : "filled",
          filledCount: result.filled,
          unmatchedCount: plan.unmatched.length + plan.review.length,
        });
        chrome.runtime.sendMessage({
          type: "SYNC_QUEUE_FILL",
          payload: { jobUrl: location.href, result },
        }).catch(() => {});
        sendResponse({ result });
        return;
      }

      if (message.type === "SUGGEST_ANSWER") {
        const payload = message.payload as {
          question: string;
          company?: string;
          jobDescription?: string;
          resumeText?: string;
        };
        const { suggestAnswer } = await import("../lib/api");
        const { getProfile } = await import("../lib/storage");
        const profile = await getProfile();
        const out = await suggestAnswer({
          question: payload.question,
          company: payload.company || extractCompanyName(),
          jobDescription: payload.jobDescription || extractJobDescription(),
          resumeText: payload.resumeText || profile.resume.parsedText,
        });
        sendResponse(out);
        return;
      }

      sendResponse({ error: `unsupported content message: ${message.type}` });
    } catch (e) {
      sendResponse({ error: String(e) });
    }
  })();
  return true;
});

observeFormChanges(() => {
  chrome.runtime.sendMessage({ type: "FORM_MUTATED", payload: { url: location.href } }).catch(() => {});
});
