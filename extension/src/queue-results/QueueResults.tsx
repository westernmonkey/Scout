import { useEffect, useState } from "react";
import type { QueueItem, QueueState } from "@shared/types";
import type { ApplicationLogEntry } from "@shared/messages";
import { sendMessage } from "../lib/messaging";
import mascotUrl from "../popup/mascot.svg";
import "./results.css";

function sourceLabel(source: QueueItem["source"]): string {
  const map: Record<QueueItem["source"], string> = {
    radar: "Radar",
    simplify: "Simplify",
    speedyapply: "SpeedyApply",
    "speedyapply-ai": "SpeedyApply AI",
    "jobright-feed": "Job Feed",
    ziprecruiter: "Healthcare Feed",
    ats: "Direct ATS",
    jobright: "Pasted link",
  };
  return map[source] ?? source;
}

function statusLabel(item: QueueItem): { text: string; tone: string } {
  if (item.submitted) return { text: "Submitted", tone: "submitted" };
  if (item.status === "opened") return { text: "Opened", tone: "opened" };
  if (item.status === "filled") return { text: "Filled", tone: "opened" };
  if (item.status === "skipped") return { text: "Skipped", tone: "muted" };
  if (item.status === "failed") return { text: "Failed", tone: "muted" };
  return { text: "Pending", tone: "pending" };
}

export function QueueResultsApp() {
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [history, setHistory] = useState<ApplicationLogEntry[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tab, setTab] = useState<"queue" | "history">("queue");

  async function refresh() {
    const [q, h] = await Promise.all([
      sendMessage("GET_QUEUE"),
      sendMessage("GET_APPLICATION_LOG"),
    ]);
    setQueue(q.queue);
    setHistory(h.entries.slice(0, 30));
  }

  useEffect(() => {
    refresh().catch(() => {});
  }, []);

  async function openItem(item: QueueItem) {
    setBusyId(item.id);
    try {
      await sendMessage("OPEN_QUEUE_ITEM", { itemId: item.id });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function markApplied(item: QueueItem) {
    setBusyId(item.id);
    try {
      await sendMessage("UPDATE_QUEUE_STATUS", { itemId: item.id, submitted: true });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function markNotApplied(item: QueueItem) {
    setBusyId(item.id);
    try {
      await sendMessage("UPDATE_QUEUE_STATUS", { itemId: item.id, notApplied: true });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  const allItems = queue?.items ?? [];
  const items = allItems.filter((i) => !i.submitted && !i.notApplied);
  const pending = items.filter((i) => i.status === "pending").length;
  const opened = items.filter((i) => i.status === "opened").length;
  const applied = allItems.filter((i) => i.submitted).length;
  const skipped = allItems.filter((i) => i.notApplied).length;

  return (
    <div className="page">
      <div className="shell">
        <header className="hero">
          <img src={mascotUrl} alt="" className="logo" />
          <div>
            <h1>Internship Queue</h1>
            <p>Open a listing, fill it with the extension, then check it off when you submit.</p>
          </div>
          <button className="ghost" onClick={() => refresh()}>Refresh</button>
        </header>

        <div className="stats">
          <div className="stat"><b>{items.length}</b><span>Remaining</span></div>
          <div className="stat"><b>{pending}</b><span>Pending</span></div>
          <div className="stat"><b>{opened}</b><span>Opened</span></div>
          <div className="stat green"><b>{applied}</b><span>Applied</span></div>
          <div className="stat muted"><b>{skipped}</b><span>Skipped</span></div>
        </div>

        <div className="tabs">
          <button className={tab === "queue" ? "on" : ""} onClick={() => setTab("queue")}>Internships</button>
          <button className={tab === "history" ? "on" : ""} onClick={() => setTab("history")}>Recent sessions</button>
        </div>

        {tab === "queue" && (
          <div className="list">
            {items.length === 0 && (
              <div className="empty">No internships yet. Run <b>Build queue</b> or paste links from the extension popup.</div>
            )}
            {items.map((item) => {
              const st = statusLabel(item);
              return (
                <div key={item.id} className="card">
                  <div className="body">
                    <div className="role">{item.role || "Internship"}</div>
                    <div className="meta">
                      <span className="badge">{sourceLabel(item.source)}</span>
                      <span className="company">{item.company || "Unknown"}</span>
                      {item.locations && <span className="loc">· {item.locations}</span>}
                      <span className={`state ${st.tone}`}>{st.text}</span>
                    </div>
                    <a className="url" href={item.url} target="_blank" rel="noreferrer">{item.url}</a>
                  </div>
                  <button className="open" onClick={() => openItem(item)} disabled={busyId === item.id}>
                    {item.status === "opened" || item.status === "filled" ? "Reopen" : "Open"}
                  </button>
                  <button
                    className="action-btn applied"
                    onClick={() => markApplied(item)}
                    disabled={busyId === item.id}
                    title="Mark as applied"
                  >
                    ✓ Applied
                  </button>
                  <button
                    className="action-btn not-applied"
                    onClick={() => markNotApplied(item)}
                    disabled={busyId === item.id}
                    title="Skip this listing"
                  >
                    ✗ Not Applied
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === "history" && (
          <div className="list">
            {history.length === 0 && <div className="empty">No fill sessions yet.</div>}
            {history.map((h) => (
              <div key={h.id} className="card">
                <div className="body">
                  <div className="role">{h.role || "Application"}</div>
                  <div className="meta">
                    <span className="company">{h.company || "Unknown"}</span>
                    <span className={`state ${h.status === "filled" ? "submitted" : "muted"}`}>{h.status}</span>
                    <span className="loc">· {h.filledCount} filled</span>
                  </div>
                  {h.jobUrl && <a className="url" href={h.jobUrl} target="_blank" rel="noreferrer">{h.jobUrl}</a>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
