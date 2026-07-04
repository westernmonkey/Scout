import { useEffect, useState } from "react";
import type { FillPlan } from "@shared/types";
import type { ApplicationLogEntry } from "@shared/messages";
import type { QueueItem, QueueState } from "@shared/types";
import { sendMessage, sendTabMessage } from "../lib/messaging";
import { learnFromScreenshot, learnFromText, getLearnQuota } from "../lib/api";
import { addLearnedPatterns, getProfile } from "../lib/storage";
import mascotUrl from "./mascot.svg";

export function PopupApp() {
  const [plan, setPlan] = useState<FillPlan | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<ApplicationLogEntry[]>([]);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [counts, setCounts] = useState({ pending: 0, opened: 0, filled: 0, skipped: 0, failed: 0, total: 0 });
  const [pasteText, setPasteText] = useState("");
  const [showPaste, setShowPaste] = useState(false);
  const [showLearn, setShowLearn] = useState(false);
  const [learnText, setLearnText] = useState("");
  const [learnFile, setLearnFile] = useState<File | null>(null);
  const [learnQuota, setLearnQuota] = useState<{ remaining: number; limit: number } | null>(null);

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

  function queueCompanyLabel(item: QueueItem): string {
    if (item.company && item.company !== "Unknown") return item.company;
    try {
      return new URL(item.url).hostname.replace(/^www\./, "");
    } catch {
      return item.source;
    }
  }

  async function refreshQueue() {
    const out = await sendMessage("GET_QUEUE");
    setQueue(out.queue);
    setCounts(out.counts);
  }

  async function refreshHistory() {
    const out = await sendMessage("GET_APPLICATION_LOG");
    setHistory(out.entries.slice(0, 5));
  }

  useEffect(() => {
    refreshQueue().catch(() => {});
    refreshHistory().catch(() => {});
  }, []);

  async function buildQueue() {
    setBusy(true); setError("");
    try {
      const out = await sendMessage("BUILD_QUEUE");
      setQueue(out.queue);
      setCounts({
        pending: out.queue.items.filter((i) => i.status === "pending").length,
        opened: out.queue.items.filter((i) => i.status === "opened").length,
        filled: out.queue.items.filter((i) => i.status === "filled").length,
        skipped: out.queue.items.filter((i) => i.status === "skipped").length,
        failed: out.queue.items.filter((i) => i.status === "failed").length,
        total: out.queue.items.length,
      });
      setStatus(
        out.added > 0
          ? `Queue built: ${out.added} internships (Radar ${out.sources.radar}, Simplify ${out.sources.simplify}, ATS ${out.sources.directAts}, Jobright ${out.sources.manual}). Target filter kept ${out.filterStats?.totalKept ?? out.added}/${out.filterStats?.totalScanned ?? out.added} scanned.`
          : `No target-company internships found (scanned ${out.filterStats?.totalScanned ?? 0}). Most targets aren't in Simplify feeds — paste Jobright/Greenhouse URLs for Qventus, Memora, Honey Health, etc.`,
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
      setStatus(`Added ${out.added} Jobright URL(s) and rebuilt queue.`);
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

  async function openItem(item: QueueItem) {
    setBusy(true); setError("");
    try {
      await sendMessage("OPEN_QUEUE_ITEM", { itemId: item.id });
      setStatus(`Opened: ${item.role || item.url}`);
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
      const out = await sendMessage("SKIP_QUEUE_ITEM", { itemId: queue?.activeItemId ?? undefined });
      setQueue(out.queue);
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
      await refreshHistory();
      await refreshQueue();
    } catch (e) {
      setError(normalizeTabMessagingError(e).message);
    } finally {
      setBusy(false);
    }
  }

  async function openExtensionsPage() {
    await chrome.tabs.create({ url: "chrome://extensions" });
  }

  async function handleLearn() {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const profile = await getProfile();
      const profileSummary = `Name: ${profile.personal.firstName} ${profile.personal.lastName}, Gender: ${profile.eeo?.gender || "Not specified"}, Race: ${profile.eeo?.race || "Not specified"}, Veteran: ${profile.eeo?.veteranStatus || "Not specified"}, Disability: ${profile.eeo?.disabilityStatus || "Not specified"}, Work Auth: ${profile.workAuthorization?.authorized || "Not specified"}`;

      let result;
      if (learnFile) {
        result = await learnFromScreenshot(learnFile, profileSummary);
      } else if (learnText.trim()) {
        result = await learnFromText(learnText, profileSummary);
      } else {
        throw new Error("Provide a description or screenshot");
      }

      if (result.patterns.length === 0) {
        setStatus("No new patterns detected. Try providing more detail.");
      } else {
        await addLearnedPatterns(result.patterns);
        setStatus(`Learned ${result.patterns.length} new pattern(s). Future fills will use these.`);
        setLearnText("");
        setLearnFile(null);
        try { setLearnQuota(await getLearnQuota()); } catch {}
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const queuePreview = (queue?.items ?? []).filter((i) => i.status === "pending" || i.status === "opened").slice(0, 10);

  return (
    <div className="wrap">
      <div className="brand">
        <img src={mascotUrl} className="brand-mascot" alt="Simplify mascot" />
        <h1>Simplify Clone</h1>
      </div>
      <div className="sub">Build queue → Open next → Start Fill. You click Submit.</div>

      <div className="section">
        <div className="section-title">Internship queue</div>
        <div className="row">
          <button className="primary" onClick={buildQueue} disabled={busy}>Build Queue</button>
          <button onClick={() => setShowPaste((v) => !v)} disabled={busy}>Paste Jobright URLs</button>
          <button onClick={openNext} disabled={busy || counts.pending === 0}>Open Next</button>
        </div>
        {showPaste && (
          <div className="paste-box">
            <textarea
              placeholder="Paste Jobright internship URLs (one per line)"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <button className="primary" onClick={pasteUrls} disabled={busy || !pasteText.trim()}>Import URLs</button>
          </div>
        )}
        <div className="stats">
          <div className="stat"><b>{counts.pending}</b><span>Pending</span></div>
          <div className="stat"><b>{counts.opened}</b><span>Opened</span></div>
          <div className="stat"><b>{counts.filled}</b><span>Filled</span></div>
          <div className="stat"><b>{counts.failed}</b><span>Failed</span></div>
        </div>
        <div className="list queue-list">
          {queuePreview.length === 0 && <div className="item">No pending/opened internships. Click Build Queue.</div>}
          {queuePreview.map((item) => (
            <div key={item.id} className={`item queue-item ${item.id === queue?.activeItemId ? "active" : ""} ${item.status === "opened" ? "opened" : ""}`}>
              <div>
                <b>{item.role || "Internship"}</b>
                <div className="muted">{queueCompanyLabel(item)} · {item.status}</div>
              </div>
              <button
                className={`mini ${item.status === "opened" ? "opened" : ""}`}
                onClick={() => openItem(item)}
                disabled={busy || item.status === "opened"}
              >
                {item.status === "opened" ? "Opened" : "Open"}
              </button>
            </div>
          ))}
        </div>
        {counts.pending > 0 && (
          <button className="linkish" onClick={skipActive} disabled={busy}>Skip current</button>
        )}
      </div>

      <div className="section">
        <div className="section-title">Start Fill (current tab)</div>
        <div className="row">
          <button className="primary" onClick={scan} disabled={busy}>Scan form</button>
          <button className="primary" onClick={fill} disabled={busy}>Start Fill</button>
          <button onClick={() => chrome.runtime.openOptionsPage()}>Profile</button>
          <button onClick={openExtensionsPage}>Extensions</button>
        </div>
      </div>

      <div className="section">
        <div className="section-title">Learn from errors</div>
        <div className="row">
          <button onClick={async () => {
            const next = !showLearn;
            setShowLearn(next);
            if (next) {
              try { setLearnQuota(await getLearnQuota()); } catch {}
            }
          }} disabled={busy}>
            {showLearn ? "Hide Learn" : "Teach Simplify"}
          </button>
          {learnQuota && <span className="muted" style={{ alignSelf: "center" }}>{learnQuota.remaining}/{learnQuota.limit} left today</span>}
        </div>
        {showLearn && (
          <div className="learn-box">
            <p>Describe what went wrong or upload a screenshot:</p>
            <textarea
              placeholder="e.g. 'Gender dropdown has options Male/Female/Other but it selected wrong one. I'm Male.'"
              value={learnText}
              onChange={(e) => setLearnText(e.target.value)}
            />
            <div className="row" style={{ marginTop: "8px" }}>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setLearnFile(e.target.files?.[0] || null)}
                style={{ fontSize: "12px", flex: 1 }}
              />
            </div>
            <button
              className="primary"
              style={{ marginTop: "8px" }}
              onClick={handleLearn}
              disabled={busy || (!learnText.trim() && !learnFile) || (learnQuota?.remaining === 0)}
            >
              Learn patterns {learnQuota?.remaining === 0 ? "(limit reached)" : ""}
            </button>
          </div>
        )}
      </div>

      {plan && (
        <div className="stats">
          <div className="stat"><b>{plan.matched.length}</b><span>Autofill</span></div>
          <div className="stat"><b>{plan.review.length}</b><span>Review</span></div>
          <div className="stat"><b>{plan.unmatched.length}</b><span>Unmatched</span></div>
        </div>
      )}
      {status && <div className="item ok">{status}</div>}
      {error && <div className="err">{error}</div>}
      {plan && plan.review.length > 0 && (
        <div className="list">
          {plan.review.map((m) => (
            <div key={m.field.id} className="item warn">
              Review: {m.field.label || m.field.placeholder || m.field.name} ({Math.round(m.confidence * 100)}%)
            </div>
          ))}
        </div>
      )}
      <div className="history">
        <h2>Recent sessions</h2>
        <div className="list">
          {history.length === 0 && <div className="item">No fills yet.</div>}
          {history.map((h) => (
            <div key={h.id} className="item">
              <b>{h.role}</b> @ {h.company} — {h.status} ({h.filledCount} filled)
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
