import type { DetectedField, FillPlan, FillResult, SuggestAnswerRequest, SuggestAnswerResponse, QueueItem, QueueItemStatus, QueueState } from "./types.js";
import type { UserProfile } from "./field-schema.js";

export type MessageType =
  | "PING"
  | "GET_PROFILE"
  | "SAVE_PROFILE"
  | "GET_SETTINGS"
  | "SAVE_SETTINGS"
  | "DETECT_FIELDS"
  | "BUILD_FILL_PLAN"
  | "EXECUTE_FILL"
  | "SUGGEST_ANSWER"
  | "LOG_APPLICATION"
  | "GET_APPLICATION_LOG"
  | "GET_TELEMETRY"
  | "BUILD_QUEUE"
  | "GET_QUEUE"
  | "OPEN_NEXT_QUEUE_ITEM"
  | "OPEN_QUEUE_ITEM"
  | "UPSERT_MANUAL_URLS"
  | "UPDATE_QUEUE_STATUS"
  | "SKIP_QUEUE_ITEM"
  | "SYNC_QUEUE_FILL"
  | "PARSE_RESUME"
  | "CHECK_BACKEND";

/** Queue / filter preferences stored in chrome.storage.local. Public defaults are all off. */
export interface ScoutSettings {
  healthcareFilterEnabled: boolean;
  fintechExcludeEnabled: boolean;
  targetCompanyBiasEnabled: boolean;
  usOnlyFilterEnabled: boolean;
}

export interface ExtensionMessage<T = unknown> {
  type: MessageType;
  payload?: T;
  requestId?: string;
}

export interface PingResponse {
  ok: boolean;
  version: string;
}

export interface GetProfileResponse {
  profile: UserProfile;
}

export interface SaveProfileRequest {
  profile: UserProfile;
}

export interface GetSettingsResponse {
  settings: ScoutSettings;
}

export interface SaveSettingsRequest {
  settings: ScoutSettings;
}

export interface DetectFieldsRequest {
  url: string;
  htmlSnapshot?: string;
}

export interface DetectFieldsResponse {
  fields: DetectedField[];
  ats: string;
  /** Set by tab-bridge when Scan/Fill targeted an ATS iframe (e.g. Greenhouse embed). */
  frameHint?: "iframe" | "top";
}

export interface BuildFillPlanRequest {
  fields: DetectedField[];
  ats: string;
}

export interface BuildFillPlanResponse {
  plan: FillPlan;
}

export interface ExecuteFillRequest {
  plan: FillPlan;
}

export interface ExecuteFillResponse {
  result: FillResult;
}

export interface LogApplicationRequest {
  company: string;
  role: string;
  jobUrl: string;
  ats: string;
  status: "filled" | "partial" | "review_needed" | "failed";
  filledCount: number;
  unmatchedCount: number;
}

export interface ApplicationLogEntry extends LogApplicationRequest {
  id: string;
  createdAt: string;
}

export interface GetApplicationLogResponse {
  entries: ApplicationLogEntry[];
}

export interface TelemetryEntry {
  ts: string;
  ats: string;
  event: string;
  detail: string;
}

export interface GetTelemetryResponse {
  entries: TelemetryEntry[];
}

export interface BuildQueueResponse {
  queue: QueueState;
  added: number;
  sources: { radar: number; feeds: number; directAts: number; manual: number };
  resultsPageUrl?: string;
  filterStats?: {
    radar: { scanned: number; kept: number };
    feeds: { scanned: number; kept: number };
    directAts: { scanned: number; kept: number };
    manual: { scanned: number; kept: number };
    feedBreakdown?: Record<string, { scanned: number; kept: number }>;
    totalScanned: number;
    totalKept: number;
  };
}

export interface GetQueueResponse {
  queue: QueueState;
  counts: { pending: number; opened: number; filled: number; skipped: number; failed: number; total: number };
}

export interface OpenQueueItemResponse {
  item: QueueItem;
  tabId: number;
}

export interface UpsertManualUrlsRequest {
  text: string;
}

export interface UpsertManualUrlsResponse {
  added: number;
  queue: QueueState;
}

export interface UpdateQueueStatusRequest {
  itemId: string;
  status?: QueueItemStatus;
  tabId?: number;
  submitted?: boolean;
  notApplied?: boolean;
}

export interface SkipQueueItemRequest {
  itemId?: string;
}

export interface SyncQueueFillRequest {
  jobUrl: string;
  result: { filled: number; failed: number; review: number };
}

export interface ParseResumeRequest {
  fileName: string;
  base64: string;
}

export interface ParseResumeResponse {
  text: string;
  skills: string[];
  education: Array<{ school: string; degree: string; major: string; startDate: string; endDate: string }>;
  workHistory: Array<{ company: string; title: string; startDate: string; endDate: string; description: string }>;
}

export interface CheckBackendResponse {
  ok: boolean;
  url: string;
}

export type MessagePayloadMap = {
  PING: undefined;
  GET_PROFILE: undefined;
  SAVE_PROFILE: SaveProfileRequest;
  GET_SETTINGS: undefined;
  SAVE_SETTINGS: SaveSettingsRequest;
  DETECT_FIELDS: DetectFieldsRequest;
  BUILD_FILL_PLAN: BuildFillPlanRequest;
  EXECUTE_FILL: ExecuteFillRequest;
  SUGGEST_ANSWER: SuggestAnswerRequest;
  LOG_APPLICATION: LogApplicationRequest;
  GET_APPLICATION_LOG: undefined;
  GET_TELEMETRY: undefined;
  BUILD_QUEUE: undefined;
  GET_QUEUE: undefined;
  OPEN_NEXT_QUEUE_ITEM: undefined;
  OPEN_QUEUE_ITEM: { itemId: string };
  UPSERT_MANUAL_URLS: UpsertManualUrlsRequest;
  UPDATE_QUEUE_STATUS: UpdateQueueStatusRequest;
  SKIP_QUEUE_ITEM: SkipQueueItemRequest;
  SYNC_QUEUE_FILL: SyncQueueFillRequest;
  PARSE_RESUME: ParseResumeRequest;
  CHECK_BACKEND: undefined;
};

export type MessageResponseMap = {
  PING: PingResponse;
  GET_PROFILE: GetProfileResponse;
  SAVE_PROFILE: { ok: boolean };
  GET_SETTINGS: GetSettingsResponse;
  SAVE_SETTINGS: { ok: boolean };
  DETECT_FIELDS: DetectFieldsResponse;
  BUILD_FILL_PLAN: BuildFillPlanResponse;
  EXECUTE_FILL: ExecuteFillResponse;
  SUGGEST_ANSWER: SuggestAnswerResponse;
  LOG_APPLICATION: { ok: boolean };
  GET_APPLICATION_LOG: GetApplicationLogResponse;
  GET_TELEMETRY: GetTelemetryResponse;
  BUILD_QUEUE: BuildQueueResponse;
  GET_QUEUE: GetQueueResponse;
  OPEN_NEXT_QUEUE_ITEM: OpenQueueItemResponse;
  OPEN_QUEUE_ITEM: OpenQueueItemResponse;
  UPSERT_MANUAL_URLS: UpsertManualUrlsResponse;
  UPDATE_QUEUE_STATUS: { ok: boolean; queue: QueueState };
  SKIP_QUEUE_ITEM: { ok: boolean; queue: QueueState };
  SYNC_QUEUE_FILL: { ok: boolean; queue: QueueState };
  PARSE_RESUME: ParseResumeResponse;
  CHECK_BACKEND: CheckBackendResponse;
};
