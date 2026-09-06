import type { ExtensionMessage } from "../core/messages";
import { buildMatches } from "../core/matcher";
import type { FillPlan } from "../core/types";
import { VERSION } from "../config";
import { detectFields } from "./detect";
import { executeFillPlan } from "./fill";
import { detectAts, extractCompanyName, extractJobDescription, extractRoleTitle } from "./site";

let lastPlan: FillPlan | null = null;

chrome.runtime.onMessage.addListener((message: ExtensionMessage, _sender, sendResponse) => {
  (async () => {
    try {
      if (message.type === "PING") {
        sendResponse({ ok: true, version: VERSION });
        return;
      }

      if (message.type === "DETECT_FIELDS") {
        const { fields, ats } = detectFields(location.href);
        sendResponse({ fields, ats });
        return;
      }

      if (message.type === "BUILD_FILL_PLAN") {
        const payload = message.payload as {
          fields?: ReturnType<typeof detectFields>["fields"];
          ats?: FillPlan["ats"];
        };
        const { getProfile } = await import("../background/storage");
        const profile = await getProfile();
        const fields = payload?.fields ?? detectFields(location.href).fields;
        const ats = payload?.ats ?? detectAts(location.href);
        const { matched, unmatched, review } = buildMatches(fields, profile);
        lastPlan = {
          ats,
          matched,
          unmatched,
          review,
          timestamp: new Date().toISOString(),
        };
        sendResponse({ plan: lastPlan });
        return;
      }

      if (message.type === "EXECUTE_FILL") {
        const payload = message.payload as { plan?: FillPlan };
        const plan = payload?.plan ?? lastPlan;
        if (!plan) throw new Error("no fill plan available");
        const { getResumeFile, logApplication } = await import("../background/storage");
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
        chrome.runtime
          .sendMessage({
            type: "SYNC_QUEUE_FILL",
            payload: { jobUrl: location.href, result },
          })
          .catch(() => {});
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
        const { getProfile } = await import("../background/storage");
        const profile = await getProfile();
        const out = await chrome.runtime.sendMessage({
          type: "SUGGEST_ANSWER",
          payload: {
            question: payload.question,
            company: payload.company || extractCompanyName(),
            jobDescription: payload.jobDescription || extractJobDescription(),
            resumeText: payload.resumeText || profile.resume.parsedText,
          },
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
