import type { ExtensionMessage } from "../core/messages";
import { buildMatches } from "../core/matcher";
import type { FillPlan, QueueItem } from "../core/types";
import { VERSION } from "../config";
import { suggestAnswer } from "./ai";
import {
  exportProfileJson,
  getApplicationLog,
  getOpenRouterKey,
  getProfile,
  getQueue,
  getQueueCounts,
  getSettings,
  importProfileJson,
  saveOpenRouterKey,
  saveProfile,
  saveSettings,
  syncQueueFromFill,
  updateQueueItem,
} from "./storage";
import {
  buildQueueFromSources,
  openNextQueueItem,
  openQueueItemById,
  skipQueueItem,
  upsertManualUrlText,
} from "./queue/build";
import { sendTabMessageWithBridge } from "./tabs";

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

        case "GET_OPENROUTER_KEY":
          sendResponse({ key: await getOpenRouterKey() });
          return;

        case "SAVE_OPENROUTER_KEY": {
          const payload = message.payload as { key: string };
          await saveOpenRouterKey(payload.key);
          sendResponse({ ok: true });
          return;
        }

        case "GET_SCHOOLS": {
          const { getUsSchools } = await import("./schools");
          sendResponse({ schools: await getUsSchools() });
          return;
        }

        case "GET_APPLICATION_LOG":
          sendResponse({ entries: await getApplicationLog() });
          return;

        case "BUILD_FILL_PLAN": {
          const payload = message.payload as
            | { fields?: import("../core/types").DetectedField[]; ats?: import("../core/types").AtsPlatform }
            | undefined;
          const detected =
            payload?.fields && payload?.ats
              ? { fields: payload.fields, ats: payload.ats }
              : await (async () => {
                  const tabId = sender.tab?.id ?? (await activeTabId());
                  return sendTabMessageWithBridge(tabId, { type: "DETECT_FIELDS", payload: message.payload });
                })();
          const profile = await getProfile();
          const { matched, unmatched, review } = buildMatches(detected.fields, profile);
          const plan: FillPlan = {
            ats: detected.ats as FillPlan["ats"],
            matched,
            unmatched,
            review,
            timestamp: new Date().toISOString(),
          };
          sendResponse({ plan });
          return;
        }

        case "EXECUTE_FILL": {
          const tabId = sender.tab?.id ?? (await activeTabId());
          const payload = message.payload as { plan: FillPlan };
          const out = await sendTabMessageWithBridge(tabId, { type: "EXECUTE_FILL", payload });
          sendResponse(out);
          return;
        }

        case "DETECT_FIELDS": {
          const tabId = sender.tab?.id ?? (await activeTabId());
          const out = await sendTabMessageWithBridge(tabId, { type: "DETECT_FIELDS", payload: message.payload });
          sendResponse(out);
          return;
        }

        case "SUGGEST_ANSWER": {
          const payload = message.payload as {
            question: string;
            company: string;
            jobDescription: string;
            resumeText: string;
          };
          const out = await suggestAnswer(payload);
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
            status?: import("../core/types").QueueItemStatus;
            tabId?: number;
            submitted?: boolean;
            notApplied?: boolean;
          };
          const patch: Partial<QueueItem> = {};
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
          const payload = message.payload as {
            jobUrl: string;
            result: { filled: number; failed: number; review: number };
          };
          await syncQueueFromFill(payload.jobUrl, payload.result);
          const queue = await getQueue();
          sendResponse({ ok: true, queue });
          return;
        }

        default:
          sendResponse({ error: `unsupported background message: ${(message as ExtensionMessage).type}` });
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

export { exportProfileJson, importProfileJson };
