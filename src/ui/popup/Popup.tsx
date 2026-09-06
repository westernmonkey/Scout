import { useEffect, useState } from "react";
import type { FillPlan } from "../../core/types";
import type { QueueState } from "../../core/types";
import { sendMessage, sendTabMessage } from "../shared/messaging";
import { Button, Card, ProgressBar, Toast } from "../shared/components";
import { IconChevronRight, IconClock, IconUser } from "../shared/icons";
import mascotUrl from "./mascot.svg";
import "./popup.css";

import { QUEUE_PAGE } from "../../config";

const RESULTS_PAGE = QUEUE_PAGE;

type BusyAction = "build" | "paste" | "next" | "skip" | "scan" | "fill" | null;

export function PopupApp() {
  const [plan, setPlan] = useState<FillPlan | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState<BusyAction>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [counts, setCounts] = useState({ pending: 0, opened: 0, filled: 0, skipped: 0, failed: 0, total: 0 });
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [tabLabel, setTabLabel] = useState("");

  const busy = busyAction !== null;
  const remaining = counts.pending + counts.opened;

  function openResultsPage() {
    chrome.tabs.create({ url: chrome.runtime.getURL(RESULTS_PAGE), active: true });
  }

  async function refreshActiveTabLabel() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) {
      setTabLabel("No page open");
      return;
    }
    if (tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
      setTabLabel("Switch to a job application tab");
      return;
    }
    try {
      const host = new URL(tab.url).hostname.replace(/^www\./, "");
      setTabLabel(host);
    } catch {
      setTabLabel("Current tab");
    }
  }

  function getSupportedTabOrThrow(tab?: chrome.tabs.Tab): { id: number } {
    if (!tab?.id) throw new Error("No active tab found. Open a job application tab and try again.");
    if (!tab.url || !/^https?:\/\//i.test(tab.url)) {
      throw new Error("Scan works only on job application pages. Click an internship Open link first, then try Scan.");
    }
    if (tab.url.startsWith("chrome-extension://")) {
      throw new Error("You're on a Scout page. Switch to the job application tab, then try Scan.");
    }
    return { id: tab.id };
  }

  function normalizeTabMessagingError(error: unknown): Error {
    const msg = String(error);
    if (msg.includes("Receiving end does not exist") || msg.includes("Could not establish connection")) {
      return new Error("Could not connect to this tab. Refresh the job form page, then try Scan again.");
    }
    if (msg.includes("Could not connect to this page")) {
      return error instanceof Error ? error : new Error(msg);
    }
    if (msg.includes("Cannot access") || msg.includes("permission")) {
      return new Error("This page is not accessible. Open a supported ATS application page.");
    }
    return error instanceof Error ? error : new Error(msg);
  }

  async function refreshQueue() {
    const out = await sendMessage("GET_QUEUE");
    setQueue(out.queue);
    setCounts(out.counts);
  }

  useEffect(() => {
    refreshQueue().catch(() => {});
    refreshActiveTabLabel().catch(() => {});
  }, []);

  async function buildQueue() {
    setBusyAction("build"); setError("");
    try {
      const out = await sendMessage("BUILD_QUEUE");
      setQueue(out.queue);
      await refreshQueue();
      const kept = out.queue.items.filter((i) => !i.submitted && !i.notApplied).length;
      setStatus(
        kept > 0
          ? `Queue built: ${kept} internships (${out.added} new). Results page opened.`
          : `No internships in the active queue (scanned ${out.filterStats?.totalScanned ?? 0}, kept ${out.filterStats?.totalKept ?? 0}).`,
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyAction(null);
    }
  }

  async function pasteUrls() {
    if (!pasteText.trim()) return;
    setBusyAction("paste"); setError("");
    try {
      const out = await sendMessage("UPSERT_MANUAL_URLS", { text: pasteText });
      setQueue(out.queue);
      await refreshQueue();
      setPasteText("");
      setShowPaste(false);
      setStatus(`Added ${out.added} URL(s) and rebuilt queue.`);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyAction(null);
    }
  }

  async function openNext() {
    setBusyAction("next"); setError("");
    try {
      const out = await sendMessage("OPEN_NEXT_QUEUE_ITEM");
      setStatus(`Opened: ${out.item.role || "role"} @ ${out.item.company || out.item.source}`);
      await refreshQueue();
      setPlan(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyAction(null);
    }
  }

  async function skipActive() {
    setBusyAction("skip"); setError("");
    try {
      await sendMessage("SKIP_QUEUE_ITEM", { itemId: queue?.activeItemId ?? undefined });
      await refreshQueue();
      setStatus("Skipped current item.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyAction(null);
    }
  }

  async function scan() {
    setBusyAction("scan"); setError("");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const active = getSupportedTabOrThrow(tab);
      const detected = await sendTabMessage(active.id, "DETECT_FIELDS");
      const built = await sendMessage("BUILD_FILL_PLAN", detected);
      setPlan(built.plan);
      setStatus(
        `Detected ${detected.fields.length} fields on ${detected.ats}${
          (detected as { frameHint?: string }).frameHint === "iframe" ? " (iframe)" : ""
        }`,
      );
    } catch (e) {
      setError(normalizeTabMessagingError(e).message);
    } finally {
      setBusyAction(null);
    }
  }

  async function fill() {
    setBusyAction("fill"); setError("");
    try {
      const profile = await sendMessage("GET_PROFILE");
      if (!profile.profile.personal.firstName || !profile.profile.personal.email) {
        throw new Error("Profile incomplete — open Profile and save your name + email first.");
      }
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const active = getSupportedTabOrThrow(tab);
      const detected = await sendTabMessage(active.id, "DETECT_FIELDS");
      const built = await sendMessage("BUILD_FILL_PLAN", detected);
      setPlan(built.plan);
      const out = await sendTabMessage(active.id, "EXECUTE_FILL", { plan: built.plan });
      setStatus(`Filled ${out.result.filled}, failed ${out.result.failed}, review ${out.result.review}. You submit.`);
      await refreshQueue();
    } catch (e) {
      setError(normalizeTabMessagingError(e).message);
    } finally {
      setBusyAction(null);
    }
  }

  const progressDone = counts.total > 0 ? counts.total - remaining : 0;

  return (
    <div className="popup">
      <header className="popup-hero">
        <img src={mascotUrl} className="popup-hero__mascot" alt="" />
        <div>
          <h1>Scout</h1>
          <p className="popup-hero__tagline">Apply faster</p>
        </div>
      </header>

      <Card className="popup-section">
        <div className="popup-section__head">
          <span className="popup-section__title">Queue</span>
          <span className="popup-section__count">{remaining} remaining</span>
        </div>
        <ProgressBar value={progressDone} max={counts.total || 1} />
        <p className="popup-section__hint">{counts.pending} pending · {counts.opened} opened</p>
        <Button variant="primary" block onClick={openResultsPage} icon={<IconChevronRight size={14} />}>
          View all internships
        </Button>
        <div className="popup-grid">
          <Button onClick={buildQueue} loading={busyAction === "build"} disabled={busy && busyAction !== "build"}>
            Build queue
          </Button>
          <Button onClick={() => setShowPaste((v) => !v)} disabled={busy}>
            Paste links
          </Button>
          <Button onClick={openNext} loading={busyAction === "next"} disabled={(busy && busyAction !== "next") || counts.pending === 0}>
            Open next
          </Button>
          <Button onClick={skipActive} loading={busyAction === "skip"} disabled={(busy && busyAction !== "skip") || remaining === 0}>
            Skip current
          </Button>
        </div>
        <div className={`popup-paste ${showPaste ? "popup-paste--open" : ""}`}>
          <textarea
            placeholder="Paste internship application links (one per line)"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
          />
          <Button variant="primary" block onClick={pasteUrls} loading={busyAction === "paste"} disabled={(busy && busyAction !== "paste") || !pasteText.trim()}>
            Add links
          </Button>
        </div>
      </Card>

      <Card className="popup-section">
        <div className="popup-section__head">
          <span className="popup-section__title">Current tab</span>
          {tabLabel && <span className="popup-section__count">{tabLabel}</span>}
        </div>
        <div className="popup-grid popup-grid--two">
          <Button variant="primary" onClick={scan} loading={busyAction === "scan"} disabled={busy && busyAction !== "scan"}>
            Scan form
          </Button>
          <Button variant="primary" onClick={fill} loading={busyAction === "fill"} disabled={busy && busyAction !== "fill"}>
            Start fill
          </Button>
        </div>
        {plan && (
          <p className="popup-plan-stats">
            <strong>{plan.matched.length}</strong> autofill · <strong>{plan.review.length}</strong> review · <strong>{plan.unmatched.length}</strong> skipped
          </p>
        )}
      </Card>

      {status && <Toast message={status} tone="success" />}
      {error && <Toast message={error} tone="error" />}

      <footer className="popup-foot">
        <button type="button" className="popup-foot__link" onClick={() => chrome.runtime.openOptionsPage()}>
          <IconUser size={13} /> Profile
        </button>
        <button type="button" className="popup-foot__link" onClick={openResultsPage}>
          <IconClock size={13} /> History
        </button>
      </footer>
    </div>
  );
}
