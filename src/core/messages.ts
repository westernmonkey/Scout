import type {
  ApplicationLogEntry,
  DetectedField,
  FillPlan,
  FillResult,
  QueueItem,
  QueueItemStatus,
  QueuePreferences,
  QueueState,
} from "./types";
import type { UserProfile } from "./profile";

export type MessageType =
  | "PING"
  | "GET_PROFILE"
  | "SAVE_PROFILE"
  | "GET_SETTINGS"
  | "SAVE_SETTINGS"
  | "GET_OPENROUTER_KEY"
  | "SAVE_OPENROUTER_KEY"
  | "GET_SCHOOLS"
  | "DETECT_FIELDS"
  | "BUILD_FILL_PLAN"
  | "EXECUTE_FILL"
  | "SUGGEST_ANSWER"
  | "LOG_APPLICATION"
  | "GET_APPLICATION_LOG"
  | "BUILD_QUEUE"
  | "GET_QUEUE"
  | "OPEN_NEXT_QUEUE_ITEM"
  | "OPEN_QUEUE_ITEM"
  | "UPSERT_MANUAL_URLS"
  | "UPDATE_QUEUE_STATUS"
  | "SKIP_QUEUE_ITEM"
  | "SYNC_QUEUE_FILL";

export interface ExtensionMessage<T = unknown> {
  type: MessageType;
  payload?: T;
  requestId?: string;
}

export type MessagePayloadMap = {
  PING: undefined;
  GET_PROFILE: undefined;
  SAVE_PROFILE: { profile: UserProfile };
  GET_SETTINGS: undefined;
  SAVE_SETTINGS: { settings: QueuePreferences };
  GET_OPENROUTER_KEY: undefined;
  SAVE_OPENROUTER_KEY: { key: string };
  GET_SCHOOLS: undefined;
  DETECT_FIELDS: { url?: string };
  BUILD_FILL_PLAN: { fields?: DetectedField[]; ats?: string };
  EXECUTE_FILL: { plan: FillPlan };
  SUGGEST_ANSWER: {
    question: string;
    company: string;
    jobDescription: string;
    resumeText: string;
  };
  LOG_APPLICATION: Omit<ApplicationLogEntry, "id" | "createdAt">;
  GET_APPLICATION_LOG: undefined;
  BUILD_QUEUE: undefined;
  GET_QUEUE: undefined;
  OPEN_NEXT_QUEUE_ITEM: undefined;
  OPEN_QUEUE_ITEM: { itemId: string };
  UPSERT_MANUAL_URLS: { text: string };
  UPDATE_QUEUE_STATUS: {
    itemId: string;
    status?: QueueItemStatus;
    tabId?: number;
    submitted?: boolean;
    notApplied?: boolean;
  };
  SKIP_QUEUE_ITEM: { itemId?: string };
  SYNC_QUEUE_FILL: { jobUrl: string; result: { filled: number; failed: number; review: number } };
};

export type MessageResponseMap = {
  PING: { ok: boolean; version: string };
  GET_PROFILE: { profile: UserProfile };
  SAVE_PROFILE: { ok: boolean };
  GET_SETTINGS: { settings: QueuePreferences };
  SAVE_SETTINGS: { ok: boolean };
  GET_OPENROUTER_KEY: { key: string };
  SAVE_OPENROUTER_KEY: { ok: boolean };
  GET_SCHOOLS: { schools: string[] };
  DETECT_FIELDS: { fields: DetectedField[]; ats: string; frameHint?: "iframe" | "top" };
  BUILD_FILL_PLAN: { plan: FillPlan };
  EXECUTE_FILL: { result: FillResult };
  SUGGEST_ANSWER: { suggestion: string; cached: boolean; questionHash: string };
  LOG_APPLICATION: { ok: boolean };
  GET_APPLICATION_LOG: { entries: ApplicationLogEntry[] };
  BUILD_QUEUE: {
    queue: QueueState;
    added: number;
    sources: { feeds: number; manual: number };
    resultsPageUrl?: string;
    filterStats?: {
      feeds: { scanned: number; kept: number };
      manual: { scanned: number; kept: number };
      totalScanned: number;
      totalKept: number;
    };
  };
  GET_QUEUE: {
    queue: QueueState;
    counts: { pending: number; opened: number; filled: number; skipped: number; failed: number; total: number };
  };
  OPEN_NEXT_QUEUE_ITEM: { item: QueueItem; tabId: number };
  OPEN_QUEUE_ITEM: { item: QueueItem; tabId: number };
  UPSERT_MANUAL_URLS: { added: number; queue: QueueState };
  UPDATE_QUEUE_STATUS: { ok: boolean; queue: QueueState };
  SKIP_QUEUE_ITEM: { ok: boolean; queue: QueueState };
  SYNC_QUEUE_FILL: { ok: boolean; queue: QueueState };
};

export const DEFAULT_QUEUE_PREFERENCES: QueuePreferences = {
  includeKeywords: [],
  excludeKeywords: [],
  usOnly: false,
};
