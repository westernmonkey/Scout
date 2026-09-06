import type { ExtensionMessage } from "@shared/messages";
import { buildMatches } from "@shared/matcher";
import type { FillPlan } from "@shared/types";
import {
  exportProfileJson,
  getApplicationLog,
  getLearnedPatterns,
  getProfile,
  getQueue,
  getQueueCounts,
  getSettings,
  getTelemetry,
  importProfileJson,
  logTelemetry,
  saveProfile,
  saveSettings,
  syncQueueFromFill,
  updateQueueItem,
} from "../lib/storage";
import {
  buildQueueFromSources,
  openNextQueueItem,
  openQueueItemById,
  skipQueueItem,
  upsertManualUrlText,
} from "./queue-manager";
import { backendUrl, checkBackendHealth, parseResumeFromPayload } from "./resume-proxy";
import { sendTabMessageWithBridge } from "../lib/tab-bridge";

const VERSION = "0.1.0";

async function activeTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("no active tab");
  return tab.id;
}

chrome.runtime.onMessage.addListener((message: ExtensionMessage, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case "PING":
          sendResponse({ ok: true, version: VERSION });
          return;

        case "GET_PROFILE":
          sendResponse({ profile: await getProfile() });
          return;

        case "SAVE_PROFILE": {
          const payload = message.payload as { profile: Awaited<ReturnType<typeof getProfile>> };
          await saveProfile(payload.profile);
          sendResponse({ ok: true });
          return;
        }

        case "GET_SETTINGS":
          sendResponse({ settings: await getSettings() });
          return;

        case "SAVE_SETTINGS": {
          const payload = message.payload as { settings: Awaited<ReturnType<typeof getSettings>> };
          await saveSettings(payload.settings);
          sendResponse({ ok: true });
          return;
        }

        case "GET_APPLICATION_LOG":
          sendResponse({ entries: await getApplicationLog() });
          return;

        case "GET_TELEMETRY":
          sendResponse({ entries: await getTelemetry() });
          return;

        case "BUILD_FILL_PLAN": {
          const payload = message.payload as { fields?: import("@shared/types").DetectedField[]; ats?: import("@shared/types").AtsPlatform } | undefined;
          const detected =
            payload?.fields && payload?.ats
              ? { fields: payload.fields, ats: payload.ats }
              : await (async () => {
                  const tabId = sender.tab?.id ?? await activeTabId();
                  return sendTabMessageWithBridge(tabId, { type: "DETECT_FIELDS", payload: message.payload });
                })();
          const profile = await getProfile();
          const learnedPatterns = await getLearnedPatterns();
          const { matched, unmatched, review } = buildMatches(detected.fields, profile, learnedPatterns);
          const plan: FillPlan = {
            ats: detected.ats,
            matched,
            unmatched,
            review,
            timestamp: new Date().toISOString(),
          };
          await logTelemetry(detected.ats, "fill_plan_built", `${matched.length} autofill, ${review.length} review`);
          sendResponse({ plan });
          return;
        }

        case "EXECUTE_FILL": {
          const tabId = sender.tab?.id ?? await activeTabId();
          const payload = message.payload as { plan: FillPlan };
          const out = await sendTabMessageWithBridge(tabId, { type: "EXECUTE_FILL", payload });
          sendResponse(out);
          return;
        }

        case "DETECT_FIELDS": {
          const tabId = sender.tab?.id ?? await activeTabId();
          const out = await sendTabMessageWithBridge(tabId, { type: "DETECT_FIELDS", payload: message.payload });
          sendResponse(out);
          return;
        }

        case "SUGGEST_ANSWER": {
          const tabId = sender.tab?.id ?? await activeTabId();
          const out = await sendTabMessageWithBridge(tabId, { type: "SUGGEST_ANSWER", payload: message.payload });
          sendResponse(out);
          return;
        }

        case "BUILD_QUEUE": {
          const out = await buildQueueFromSources();
          sendResponse(out);
          return;
        }

        case "GET_QUEUE": {
          const queue = await getQueue();
          sendResponse({ queue, counts: getQueueCounts(queue) });
          return;
        }

        case "OPEN_NEXT_QUEUE_ITEM": {
          const out = await openNextQueueItem();
          sendResponse(out);
          return;
        }

        case "OPEN_QUEUE_ITEM": {
          const payload = message.payload as { itemId: string };
          const out = await openQueueItemById(payload.itemId);
          sendResponse(out);
          return;
        }

        case "UPSERT_MANUAL_URLS": {
          const payload = message.payload as { text: string };
          const out = await upsertManualUrlText(payload.text);
          sendResponse(out);
          return;
        }

        case "UPDATE_QUEUE_STATUS": {
          const payload = message.payload as {
            itemId: string;
            status?: import("@shared/types").QueueItemStatus;
            tabId?: number;
            submitted?: boolean;
            notApplied?: boolean;
          };
          const patch: Partial<import("@shared/types").QueueItem> = {};
          if (payload.status !== undefined) patch.status = payload.status;
          if (payload.tabId !== undefined) patch.tabId = payload.tabId;
          if (payload.submitted !== undefined) patch.submitted = payload.submitted;
          if (payload.notApplied !== undefined) patch.notApplied = payload.notApplied;
          const queue = await updateQueueItem(payload.itemId, patch);
          sendResponse({ ok: true, queue });
          return;
        }

        case "SKIP_QUEUE_ITEM": {
          const payload = message.payload as { itemId?: string };
          const queue = await skipQueueItem(payload?.itemId);
          sendResponse({ ok: true, queue });
          return;
        }

        case "SYNC_QUEUE_FILL": {
          const payload = message.payload as { jobUrl: string; result: { filled: number; failed: number; review: number } };
          await syncQueueFromFill(payload.jobUrl, payload.result);
          const queue = await getQueue();
          sendResponse({ ok: true, queue });
          return;
        }

        case "PARSE_RESUME": {
          const payload = message.payload as { fileName: string; base64: string };
          const parsed = await parseResumeFromPayload(payload.fileName, payload.base64);
          sendResponse(parsed);
          return;
        }

        case "CHECK_BACKEND": {
          const ok = await checkBackendHealth();
          sendResponse({ ok, url: backendUrl() });
          return;
        }

        default:
          sendResponse({ error: `unsupported background message: ${message.type}` });
      }
    } catch (e) {
      sendResponse({ error: String(e) });
    }
  })();
  return true;
});

chrome.runtime.onInstalled.addListener(async () => {
  const profile = await getProfile();
  if (!profile.personal.email) {
    await saveProfile(profile);
  }
});

// expose profile import/export helpers for options page via messages later
export { exportProfileJson, importProfileJson };
