import React, { useEffect, useState } from "react";
import type { QueueItem, QueueState } from "@shared/types";
import { sendMessage } from "../lib/messaging";
import mascotUrl from "../popup/mascot.svg";
import "./results.css";

function sourceLabel(source: QueueItem["source"]): string {
  const map: Record<QueueItem["source"], string> = {
    radar: "Radar",
    simplify: "Simplify",
    speedyapply: "SpeedyApply SWE",
    "speedyapply-ai": "SpeedyApply AI",
    "jobright-feed": "Job Feed",
    ziprecruiter: "ZipRecruiter",
    ats: "ATS Board",
    jobright: "Manual URL",
  };
  return map[source] ?? source;
}

export function QueueResultsApp() {
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function refresh() {
    const out = await sendMessage("GET_QUEUE");
    setQueue(out.queue);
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

  const items = queue?.items ?? [];
  const pending = items.filter((i) => i.status === "pending").length;

  return (
    <div className="wrap">
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <img src={mascotUrl} alt="" style={{ width: 32, height: 32, borderRadius: 10 }} />
        <div>
          <h1>Internship Queue Results</h1>
          <div className="sub">Click Apply to open each listing, then use the extension popup to Scan + Start Fill.</div>
        </div>
      </div>

      <div className="stats">
        <div className="stat"><b>{items.length}</b><span>Total</span></div>
        <div className="stat"><b>{pending}</b><span>Pending</span></div>
        <div className="stat"><b>{items.filter((i) => i.status === "opened").length}</b><span>Opened</span></div>
        <div className="stat"><b>{items.filter((i) => i.status === "filled").length}</b><span>Filled</span></div>
      </div>

      <div className="toolbar">
        <button onClick={() => refresh()}>Refresh</button>
      </div>

      <div className="list">
        {items.length === 0 && <div className="empty">No internships in queue. Run Build Queue from the extension popup.</div>}
        {items.map((item) => (
          <div key={item.id} className="row-item">
            <div>
              <div className="title">{item.role || "Internship"}</div>
              <div className="meta">
                <span className="badge">{sourceLabel(item.source)}</span>
                {item.company || "Unknown"}
                {item.locations ? ` · ${item.locations}` : ""}
                {item.status !== "pending" ? ` · ${item.status}` : ""}
              </div>
              {item.sourceFeedUrl && (
                <div className="meta" style={{ marginTop: 4 }}>
                  Source: <a className="feed-link" href={item.sourceFeedUrl} target="_blank" rel="noreferrer">{item.sourceFeedUrl}</a>
                </div>
              )}
              <div className="meta" style={{ marginTop: 4, wordBreak: "break-all" }}>{item.url}</div>
            </div>
            <button
              className="primary"
              onClick={() => openItem(item)}
              disabled={busyId === item.id || item.status === "opened"}
            >
              {item.status === "opened" ? "Opened" : "Apply"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
