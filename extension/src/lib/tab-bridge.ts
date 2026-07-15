import type { ExtensionMessage } from "@shared/messages";

const INJECT_WAIT_MS = 150;
const FRAME_CACHE_MS = 90_000;
const ATS_FRAME_RE =
  /greenhouse\.io|job-boards\.greenhouse|boards\.greenhouse|jobs\.lever\.co|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|icims\.com/i;

/** Prefer the same ATS iframe for Detect → Fill within a short window. */
const frameCache = new Map<number, { frameId: number; at: number }>();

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

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function pingFrame(tabId: number, frameId: number): Promise<boolean> {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: "PING" }, { frameId });
    return Boolean(ping?.ok);
  } catch {
    return false;
  }
}

export async function ensureContentScript(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    files: contentScriptFiles(),
  });
  await sleep(INJECT_WAIT_MS);

  const frames = (await chrome.webNavigation.getAllFrames({ tabId })) ?? [{ frameId: 0, url: "", errorOccurred: false } as chrome.webNavigation.GetAllFrameResultDetails];
  let anyAlive = false;
  for (const f of frames) {
    if (await pingFrame(tabId, f.frameId)) {
      anyAlive = true;
      break;
    }
  }

  if (!anyAlive) {
    throw new Error(
      "Scout could not connect to this page. Open the job application form in this tab, refresh it, then try Scan again.",
    );
  }
}

type FrameProbe = {
  frameId: number;
  url: string;
  fieldCount: number;
  identityHints: number;
  ats?: string;
};

async function detectInFrame(tabId: number, frameId: number): Promise<FrameProbe | null> {
  if (!(await pingFrame(tabId, frameId))) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId] },
        files: contentScriptFiles(),
      });
      await sleep(80);
    } catch {
      return null;
    }
  }
  try {
    const out = await chrome.tabs.sendMessage(
      tabId,
      { type: "DETECT_FIELDS", requestId: crypto.randomUUID() },
      { frameId },
    );
    if (!out || out.error) return null;
    const fields = (out.fields ?? []) as Array<{ label?: string; name?: string; inputType?: string }>;
    const identityHints = fields.filter((f) => {
      const blob = `${f.label ?? ""} ${f.name ?? ""} ${f.inputType ?? ""}`.toLowerCase();
      return /first.?name|last.?name|email|phone|country|city|resume|linkedin|first_name|last_name/.test(blob)
        || f.inputType === "email"
        || f.inputType === "tel";
    }).length;
    return {
      frameId,
      url: "",
      fieldCount: fields.length,
      identityHints,
      ats: out.ats,
    };
  } catch {
    return null;
  }
}

async function topPageHasGreenhouseEmbed(tabId: number): Promise<boolean> {
  try {
    const injected = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      func: () => {
        const href = location.href;
        if (/[?&]gh_jid=|[?&]gh_src=/i.test(href)) return true;
        return Boolean(
          document.querySelector(
            "#grnhse_app, #grnhse_iframe, iframe#grnhse_iframe, iframe[src*='greenhouse'], form#application_form, form[action*='greenhouse']",
          ),
        );
      },
    });
    return Boolean(injected[0]?.result);
  } catch {
    return false;
  }
}

async function pickBestFrameId(tabId: number, preferCached: boolean): Promise<number> {
  if (preferCached) {
    const cached = frameCache.get(tabId);
    if (cached && Date.now() - cached.at < FRAME_CACHE_MS) {
      if (await pingFrame(tabId, cached.frameId)) return cached.frameId;
    }
  }

  const frames = (await chrome.webNavigation.getAllFrames({ tabId })) ?? [];
  const usable = frames.filter((f) => f.url && !f.errorOccurred && /^https?:/i.test(f.url));

  const atsUrlFrames = usable.filter((f) => ATS_FRAME_RE.test(f.url));
  if (atsUrlFrames.length) {
    // Prefer greenhouse specifically when multiple ATS frames exist.
    const gh = atsUrlFrames.find((f) => /greenhouse\.io/i.test(f.url));
    const preferred = gh ?? atsUrlFrames[0]!;
    // Wait briefly if greenhouse embed markers exist but frame just mounted.
    if (/greenhouse\.io/i.test(preferred.url) || (await topPageHasGreenhouseEmbed(tabId))) {
      for (let i = 0; i < 6; i++) {
        const probe = await detectInFrame(tabId, preferred.frameId);
        if (probe && probe.fieldCount >= 3) {
          frameCache.set(tabId, { frameId: preferred.frameId, at: Date.now() });
          return preferred.frameId;
        }
        await sleep(200);
        const refreshed = ((await chrome.webNavigation.getAllFrames({ tabId })) ?? []).find((f) =>
          /greenhouse\.io/i.test(f.url || ""),
        );
        if (refreshed) {
          const again = await detectInFrame(tabId, refreshed.frameId);
          if (again && again.fieldCount >= 3) {
            frameCache.set(tabId, { frameId: refreshed.frameId, at: Date.now() });
            return refreshed.frameId;
          }
        }
      }
    }
    frameCache.set(tabId, { frameId: preferred.frameId, at: Date.now() });
    return preferred.frameId;
  }

  if (await topPageHasGreenhouseEmbed(tabId)) {
    for (let i = 0; i < 10; i++) {
      const refreshed = ((await chrome.webNavigation.getAllFrames({ tabId })) ?? []).find((f) =>
        /greenhouse\.io/i.test(f.url || ""),
      );
      if (refreshed) {
        const probe = await detectInFrame(tabId, refreshed.frameId);
        if (probe && probe.fieldCount >= 2) {
          frameCache.set(tabId, { frameId: refreshed.frameId, at: Date.now() });
          return refreshed.frameId;
        }
      }
      await sleep(250);
    }
  }

  // Score remaining frames by application-likeness.
  const scores: FrameProbe[] = [];
  for (const f of usable) {
    const probe = await detectInFrame(tabId, f.frameId);
    if (!probe) continue;
    scores.push({ ...probe, url: f.url });
  }
  scores.sort((a, b) => {
    const sa = a.identityHints * 10 + a.fieldCount;
    const sb = b.identityHints * 10 + b.fieldCount;
    return sb - sa;
  });
  const best = scores[0];
  const frameId = best && (best.identityHints > 0 || best.fieldCount >= 4) ? best.frameId : 0;
  frameCache.set(tabId, { frameId, at: Date.now() });
  return frameId;
}

function messagePrefersCachedFrame(message: ExtensionMessage): boolean {
  return message.type === "EXECUTE_FILL" || message.type === "BUILD_FILL_PLAN";
}

export async function sendTabMessageWithBridge<T>(
  tabId: number,
  message: ExtensionMessage,
): Promise<T> {
  await ensureContentScript(tabId);
  const preferCached = messagePrefersCachedFrame(message);
  const frameId = await pickBestFrameId(tabId, preferCached);

  // Fresh detect should refresh cache for subsequent fill.
  if (message.type === "DETECT_FIELDS") {
    frameCache.set(tabId, { frameId, at: Date.now() });
  }

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, message, { frameId }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) reject(new Error(response.error));
      else {
        // Annotate which frame we used (popup can show ats (iframe) without layout change).
        if (response && typeof response === "object" && frameId !== 0) {
          (response as { frameHint?: string }).frameHint = "iframe";
        }
        resolve(response as T);
      }
    });
  });
}
