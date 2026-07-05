import { useEffect, useState } from "react";
import type { FillPlan } from "@shared/types";
import type { QueueState } from "@shared/types";
import { sendMessage, sendTabMessage } from "../lib/messaging";
import mascotUrl from "./mascot.svg";

const RESULTS_PAGE = "src/queue-results/index.html";

export function PopupApp() {
  const [plan, setPlan] = useState<FillPlan | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [counts, setCounts] = useState({ pending: 0, opened: 0, filled: 0, skipped: 0, failed: 0, total: 0 });
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);

  function openResultsPage() {
    chrome.tabs.create({ url: chrome.runtime.getURL(RESULTS_PAGE), active: true });
  }

  function getSupportedTabOrThrow(tab?: chrome.tabs.Tab): { id: number } {
    if (!tab?.id) throw new Error("No active tab found. Open a job application tab and try again.");
    if (!tab.url || !/^https?:\/\//i.test(tab.url)) {
      throw new Error("Scan works only on http(s) job pages. Open an ATS application page and retry.");
    }
    return { id: tab.id };
  }

  function normalizeTabMessagingError(error: unknown): Error {
    const msg = String(error);
    if (msg.includes("Receiving end does not exist")) {
      return new Error("Could not connect to that page. Refresh the job form tab and try Scan again.");
    }
    if (msg.includes("Cannot access") || msg.includes("permission")) {
      return new Error("This page is not accessible to the extension. Open a supported ATS application page.");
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
  }, []);

  async function buildQueue() {
    setBusy(true); setError("");
    try {
      const out = await sendMessage("BUILD_QUEUE");
      setQueue(out.queue);
      await refreshQueue();
      setStatus(
        out.added > 0
          ? `Queue built: ${out.added} internships. Results page opened.`
          : `No new internships found (scanned ${out.filterStats?.totalScanned ?? 0}). Results page opened.`,
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function pasteUrls() {
    if (!pasteText.trim()) return;
    setBusy(true); setError("");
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
      setBusy(false);
    }
  }

  async function openNext() {
    setBusy(true); setError("");
    try {
      const out = await sendMessage("OPEN_NEXT_QUEUE_ITEM");
      setStatus(`Opened: ${out.item.role || "role"} @ ${out.item.company || out.item.source}`);
      await refreshQueue();
      setPlan(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function skipActive() {
    setBusy(true); setError("");
    try {
      await sendMessage("SKIP_QUEUE_ITEM", { itemId: queue?.activeItemId ?? undefined });
      await refreshQueue();
      setStatus("Skipped current item.");
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function scan() {
    setBusy(true); setError("");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const active = getSupportedTabOrThrow(tab);
      const detected = await sendTabMessage(active.id, "DETECT_FIELDS");
      const built = await sendMessage("BUILD_FILL_PLAN", detected);
      setPlan(built.plan);
      setStatus(`Detected ${detected.fields.length} fields on ${detected.ats}`);
    } catch (e) {
      setError(normalizeTabMessagingError(e).message);
    } finally {
      setBusy(false);
    }
  }

  async function fill() {
    setBusy(true); setError("");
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
      setBusy(false);
    }
  }

  return (
    <div className="wrap">
      <header className="brand">
        <img src={mascotUrl} className="brand-mascot" alt="" />
        <div>
          <h1>Simplify Clone</h1>
          <p className="sub">Build queue → Apply → Scan + Fill</p>
        </div>
      </header>

      <section className="card">
        <div className="card-head">
          <span className="card-title">Internship queue</span>
          <span className="pill">{counts.total} total</span>
        </div>
        <div className="stat-row">
          <div className="stat"><b>{counts.pending}</b><span>Pending</span></div>
          <div className="stat"><b>{counts.opened}</b><span>Opened</span></div>
          <div className="stat submitted"><b>{counts.filled}</b><span>Submitted</span></div>
        </div>
        <button className="primary block" onClick={openResultsPage}>View all internships →</button>
        <div className="btn-grid">
          <button onClick={buildQueue} disabled={busy}>Build queue</button>
          <button onClick={() => setShowPaste((v) => !v)} disabled={busy}>Paste links</button>
          <button onClick={openNext} disabled={busy || counts.pending === 0}>Open next</button>
          <button onClick={skipActive} disabled={busy || (counts.pending + counts.opened) === 0}>Skip current</button>
        </div>
        {showPaste && (
          <div className="paste-box">
            <textarea
              placeholder="Paste internship application links (one per line)"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <button className="primary block" onClick={pasteUrls} disabled={busy || !pasteText.trim()}>Add links</button>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <span className="card-title">Fill current tab</span>
        </div>
        <div className="btn-grid two">
          <button className="primary" onClick={scan} disabled={busy}>Scan form</button>
          <button className="primary" onClick={fill} disabled={busy}>Start fill</button>
        </div>
        {plan && (
          <div className="stat-row">
            <div className="stat"><b>{plan.matched.length}</b><span>Autofill</span></div>
            <div className="stat"><b>{plan.review.length}</b><span>Review</span></div>
            <div className="stat"><b>{plan.unmatched.length}</b><span>Skipped</span></div>
          </div>
        )}
      </section>

      {status && <div className="toast ok">{status}</div>}
      {error && <div className="toast err">{error}</div>}

      <footer className="foot">
        <button className="linkish" onClick={() => chrome.runtime.openOptionsPage()}>Profile & resume</button>
        <button className="linkish" onClick={openResultsPage}>History</button>
      </footer>
    </div>
  );
}
