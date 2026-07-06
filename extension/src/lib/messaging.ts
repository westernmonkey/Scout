import type { ExtensionMessage } from "@shared/messages";
import type { MessageResponseMap } from "@shared/messages";
import { sendTabMessageWithBridge } from "./tab-bridge";

export function sendMessage<T extends ExtensionMessage["type"]>(
  type: T,
  payload?: unknown,
): Promise<MessageResponseMap[T]> {
  const msg: ExtensionMessage = { type, payload, requestId: crypto.randomUUID() };
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response as MessageResponseMap[T]);
    });
  });
}

export function sendTabMessage<T extends ExtensionMessage["type"]>(
  tabId: number,
  type: T,
  payload?: unknown,
): Promise<MessageResponseMap[T]> {
  const msg: ExtensionMessage = { type, payload, requestId: crypto.randomUUID() };
  return sendTabMessageWithBridge(tabId, msg);
}
