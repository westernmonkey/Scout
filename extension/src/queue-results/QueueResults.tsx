import { useEffect, useRef, useState } from "react";
import type { QueueItem, QueueState } from "@shared/types";
import type { ApplicationLogEntry } from "@shared/messages";
import { sendMessage } from "../lib/messaging";
import { shouldExcludeFromQueue } from "../background/healthcare-filter";
import mascotUrl from "../popup/mascot.svg";
import { Badge, Button, EmptyState, Stat, Toast } from "../ui/components";
import { copyToClipboard, formatJobUrl } from "../ui/format";
import {
  IconArchive,
  IconBriefcase,
  IconCheck,
  IconClock,
  IconCopy,
  IconRefresh,
  IconX,
} from "../ui/icons";
import "./results.css";

type Tab = "active" | "archive" | "sessions";

interface UndoState {
  message: string;
  itemId: string;
  field: "submitted" | "notApplied";
}

function sourceLabel(source: QueueItem["source"]): string {
  const map: Record<QueueItem["source"], string> = {
    radar: "Radar",
    simplify: "Internship Feed",
    speedyapply: "SpeedyApply",
    "speedyapply-ai": "SpeedyApply AI",
    "jobright-feed": "Job Feed",
    "jobright-pm": "PM Feed",
    ziprecruiter: "Healthcare Feed",
    ats: "Direct ATS",
    jobright: "Pasted link",
  };
  return map[source] ?? source;
}

function statusLabel(item: QueueItem): { text: string; tone: "default" | "green" | "warn" | "muted" | "danger" } {
  if (item.submitted) return { text: "Applied", tone: "green" };
  if (item.notApplied) return { text: "Skipped", tone: "muted" };
  if (item.status === "opened") return { text: "Opened", tone: "warn" };
  if (item.status === "filled") return { text: "Filled", tone: "warn" };
  if (item.status === "skipped") return { text: "Skipped", tone: "muted" };
  if (item.status === "failed") return { text: "Failed", tone: "danger" };
  return { text: "Pending", tone: "default" };
}

export function QueueResultsApp() {
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [history, setHistory] = useState<ApplicationLogEntry[]>([]);
  const [fintechExcludeEnabled, setFintechExcludeEnabled] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [exitingIds, setExitingIds] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<Tab>("active");
  const [undo, setUndo] = useState<UndoState | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function refresh() {
    const q = await sendMessage("GET_QUEUE");
    setQueue(q.queue);
    const extras = await Promise.allSettled([
      sendMessage("GET_APPLICATION_LOG"),
      sendMessage("GET_SETTINGS"),
    ]);
    const historyResult = extras[0];
    const settingsResult = extras[1];
    if (historyResult.status === "fulfilled") {
      setHistory(historyResult.value.entries.slice(0, 30));
    }
    if (settingsResult.status === "fulfilled") {
      setFintechExcludeEnabled(settingsResult.value.settings.fintechExcludeEnabled);
    }
  }

  useEffect(() => {
    refresh().catch(() => {});
    const onChanged = (
      changes: { [key: string]: chrome.storage.StorageChange },
      area: string,
    ) => {
      if (area === "local" && (changes.internshipQueue || changes.scoutSettings)) {
        refresh().catch(() => {});
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => {
      chrome.storage.onChanged.removeListener(onChanged);
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  function showUndo(message: string, itemId: string, field: "submitted" | "notApplied") {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ message, itemId, field });
    undoTimer.current = setTimeout(() => setUndo(null), 5000);
  }

  async function animateThenRefresh(itemId: string, action: () => Promise<void>, undoMsg: string, field: "submitted" | "notApplied") {
    setExitingIds((prev) => new Set(prev).add(itemId));
    setBusyId(itemId);
    await new Promise((r) => setTimeout(r, 280));
    try {
      await action();
      showUndo(undoMsg, itemId, field);
      await refresh();
    } finally {
      setExitingIds((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
      setBusyId(null);
    }
  }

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
    await animateThenRefresh(
      item.id,
      () => sendMessage("UPDATE_QUEUE_STATUS", { itemId: item.id, submitted: true }),
      "Marked applied",
      "submitted",
    );
  }

  async function markNotApplied(item: QueueItem) {
    await animateThenRefresh(
      item.id,
      () => sendMessage("UPDATE_QUEUE_STATUS", { itemId: item.id, notApplied: true }),
      "Marked not applied",
      "notApplied",
    );
  }

  async function restoreItem(item: QueueItem) {
    setBusyId(item.id);
    try {
      const patch: { submitted?: boolean; notApplied?: boolean } = {};
      if (item.submitted) patch.submitted = false;
      if (item.notApplied) patch.notApplied = false;
      await sendMessage("UPDATE_QUEUE_STATUS", { itemId: item.id, ...patch });
      await refresh();
      setTab("active");
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndo() {
    if (!undo) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
    setBusyId(undo.itemId);
    try {
      const patch = undo.field === "submitted"
        ? { submitted: false }
        : { notApplied: false };
      await sendMessage("UPDATE_QUEUE_STATUS", { itemId: undo.itemId, ...patch });
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  const allItems = queue?.items ?? [];
  const activeItems = allItems.filter(
    (i) =>
      !i.submitted
      && !i.notApplied
      && !(fintechExcludeEnabled && shouldExcludeFromQueue(i)),
  );
  const archiveItems = allItems.filter((i) => i.submitted || i.notApplied);
  const pending = activeItems.filter((i) => i.status === "pending").length;
  const opened = activeItems.filter((i) => i.status === "opened" || i.status === "filled").length;
  const applied = allItems.filter((i) => i.submitted).length;
  const skipped = allItems.filter((i) => i.notApplied).length;

  function renderJobCard(item: QueueItem, mode: "active" | "archive") {
    const st = statusLabel(item);
    const urlInfo = formatJobUrl(item.url);
    const isExiting = exitingIds.has(item.id);

    return (
      <div key={item.id} className={`job-card ${isExiting ? "scout-exiting" : "scout-animate-in"}`}>
        <div className="job-card__body">
          <div className="job-card__role">{item.role || "Internship"}</div>
          <div className="job-card__meta">
            <Badge tone="default">{sourceLabel(item.source)}</Badge>
            <span className="job-card__company">{item.company || "Unknown"}</span>
            {item.locations && <span className="job-card__loc">· {item.locations}</span>}
            <Badge tone={st.tone}>{st.text}</Badge>
          </div>
          <div className="job-card__url">
            <span className="job-card__domain">{urlInfo.domain}</span>
            <a className="job-card__path" href={urlInfo.href} target="_blank" rel="noreferrer">
              {urlInfo.display.replace(urlInfo.domain, "").replace(/^\//, "") || urlInfo.display}
            </a>
            <button
              type="button"
              className="job-card__copy"
              title="Copy link"
              aria-label="Copy link"
              onClick={() => copyToClipboard(item.url)}
            >
              <IconCopy size={14} />
            </button>
          </div>
        </div>
        <div className="job-card__actions">
          {mode === "active" ? (
            <>
              <Button
                variant="primary"
                onClick={() => openItem(item)}
                disabled={busyId === item.id}
                loading={busyId === item.id}
              >
                {item.status === "opened" || item.status === "filled" ? "Reopen" : "Open"}
              </Button>
              <Button
                variant="icon"
                className="scout-btn--primary"
                onClick={() => markApplied(item)}
                disabled={busyId === item.id}
                title="Mark as applied"
                aria-label="Mark as applied"
              >
                <IconCheck size={16} />
              </Button>
              <Button
                variant="icon"
                className="scout-btn--danger"
                onClick={() => markNotApplied(item)}
                disabled={busyId === item.id}
                title="Not applied — skip"
                aria-label="Not applied — skip"
              >
                <IconX size={16} />
              </Button>
            </>
          ) : (
            <Button variant="ghost" onClick={() => restoreItem(item)} disabled={busyId === item.id}>
              Restore
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="results-page">
      <div className="results-shell">
        <header className="results-hero">
          <img src={mascotUrl} alt="" className="results-hero__logo" />
          <div className="results-hero__text">
            <h1>Scout</h1>
            <p>Open a listing, fill with the extension, then mark it applied.</p>
          </div>
          <Button variant="ghost" icon={<IconRefresh size={14} />} onClick={() => refresh()}>
            Refresh
          </Button>
        </header>

        <div className="results-stats">
          <Stat value={activeItems.length} label="Active" icon={<IconBriefcase size={14} />} />
          <Stat value={pending} label="Pending" />
          <Stat value={opened} label="Opened" tone="default" />
          <Stat value={applied} label="Applied" tone="green" icon={<IconCheck size={14} />} />
          <Stat value={skipped} label="Skipped" tone="muted" icon={<IconX size={14} />} />
        </div>

        <div className="results-tabs">
          <button type="button" className={tab === "active" ? "on" : ""} onClick={() => setTab("active")}>
            Active
          </button>
          <button type="button" className={tab === "archive" ? "on" : ""} onClick={() => setTab("archive")}>
            <IconArchive size={14} /> Archive
          </button>
          <button type="button" className={tab === "sessions" ? "on" : ""} onClick={() => setTab("sessions")}>
            <IconClock size={14} /> Sessions
          </button>
        </div>

        {tab === "active" && (
          <div className="results-list">
            {activeItems.length === 0 ? (
              <EmptyState title="No active internships">
                Run <strong>Build queue</strong> or paste links from the Scout popup.
              </EmptyState>
            ) : (
              activeItems.map((item) => renderJobCard(item, "active"))
            )}
          </div>
        )}

        {tab === "archive" && (
          <div className="results-list">
            {archiveItems.length === 0 ? (
              <EmptyState title="Archive is empty">
                Applied and skipped listings show up here.
              </EmptyState>
            ) : (
              archiveItems.map((item) => renderJobCard(item, "archive"))
            )}
          </div>
        )}

        {tab === "sessions" && (
          <div className="results-list">
            {history.length === 0 ? (
              <EmptyState title="No fill sessions yet">
                Scan and fill a form to see session history here.
              </EmptyState>
            ) : (
              history.map((h) => {
                const urlInfo = h.jobUrl ? formatJobUrl(h.jobUrl) : null;
                return (
                  <div key={h.id} className="job-card scout-animate-in">
                    <div className="job-card__body">
                      <div className="job-card__role">{h.role || "Application"}</div>
                      <div className="job-card__meta">
                        <span className="job-card__company">{h.company || "Unknown"}</span>
                        <Badge tone={h.status === "filled" ? "green" : "muted"}>{h.status}</Badge>
                        <span className="job-card__loc">· {h.filledCount} filled</span>
                      </div>
                      {urlInfo && (
                        <div className="job-card__url">
                          <span className="job-card__domain">{urlInfo.domain}</span>
                          <a className="job-card__path" href={urlInfo.href} target="_blank" rel="noreferrer">
                            {urlInfo.display}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {undo && (
          <div className="results-toast-wrap">
            <Toast message={undo.message} action="Undo" onAction={handleUndo} tone="success" />
          </div>
        )}
      </div>
    </div>
  );
}
