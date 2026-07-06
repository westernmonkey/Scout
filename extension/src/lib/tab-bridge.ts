import type { ExtensionMessage } from "@shared/messages";

const INJECT_WAIT_MS = 150;

function isNoReceiverError(error: unknown): boolean {
  const msg = String(error);
  return (
    msg.includes("Receiving end does not exist") ||
    msg.includes("Could not establish connection")
  );
}

function contentScriptFiles(): string[] {
  const manifest = chrome.runtime.getManifest();
  const entry = manifest.content_scripts?.find((cs) => cs.js?.length);
  if (!entry?.js?.length) throw new Error("Scout content script is not configured in the manifest.");
  return entry.js;
}

export async function ensureContentScript(tabId: number): Promise<void> {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: "PING" });
    if (ping?.ok) return;
  } catch (e) {
    if (!isNoReceiverError(e)) throw e;
  }

  await chrome.scripting.executeScript({
    target: { tabId, allFrames: false },
    files: contentScriptFiles(),
  });

  await new Promise((r) => setTimeout(r, INJECT_WAIT_MS));

  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: "PING" });
    if (ping?.ok) return;
  } catch (e) {
    if (isNoReceiverError(e)) {
      throw new Error(
        "Scout could not connect to this page. Open the job application form in this tab, refresh it, then try Scan again.",
      );
    }
    throw e;
  }
}

export async function sendTabMessageWithBridge<T>(
  tabId: number,
  message: ExtensionMessage,
): Promise<T> {
  await ensureContentScript(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) reject(new Error(response.error));
      else resolve(response as T);
    });
  });
}
