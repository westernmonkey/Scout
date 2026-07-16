import type { FieldKey } from "./field-schema.js";

export type AtsPlatform =
  | "greenhouse"
  | "lever"
  | "workday"
  | "icims"
  | "taleo"
  | "smartrecruiters"
  | "bamboohr"
  | "linkedin"
  | "indeed"
  | "paycor"
  | "generic";

export type FillBucket = "autofill" | "review" | "ignore";

export interface DetectedField {
  id: string;
  selector: string;
  tag: string;
  inputType: string;
  label: string;
  placeholder: string;
  autocomplete: string;
  section: string;
  name: string;
  ariaLabel: string;
  required: boolean;
  isFile: boolean;
  isTextarea: boolean;
  isSelect: boolean;
  isCustomDropdown: boolean;
  /** 0-based work/education block ordinal from detector when section has no explicit N. */
  experienceIndex?: number;
}

export interface MatchedField {
  field: DetectedField;
  profileKey: FieldKey | "custom";
  value: string;
  confidence: number;
  bucket: FillBucket;
  reason: string;
}

export interface FillPlan {
  ats: AtsPlatform;
  matched: MatchedField[];
  unmatched: DetectedField[];
  review: MatchedField[];
  timestamp: string;
}

export interface FillResult {
  filled: number;
  failed: number;
  skipped: number;
  review: number;
  details: Array<{ fieldId: string; status: "filled" | "failed" | "skipped"; message: string }>;
}

export interface SuggestAnswerRequest {
  question: string;
  company: string;
  jobDescription: string;
  resumeText: string;
}

export interface SuggestAnswerResponse {
  suggestion: string;
  cached: boolean;
  questionHash: string;
}

export type QueueSource =
  | "radar"
  | "simplify"
  | "speedyapply"
  | "speedyapply-ai"
  | "jobright-feed"
  | "jobright-pm"
  | "ziprecruiter"
  | "ats"
  | "jobright";

export type QueueItemStatus = "pending" | "opened" | "filled" | "skipped" | "failed";

export interface QueueItem {
  id: string;
  source: QueueSource;
  company: string;
  role: string;
  url: string;
  status: QueueItemStatus;
  createdAt: string;
  openedAt?: string;
  tabId?: number;
  locations?: string;
  sourceFeedUrl?: string;
  submitted?: boolean;
  notApplied?: boolean;
}

export interface QueueState {
  items: QueueItem[];
  activeItemId: string | null;
  builtAt: string | null;
}

export interface RawQueueCandidate {
  source: QueueSource;
  company: string;
  role: string;
  url: string;
  locations?: string[];
  sourceFeedUrl?: string;
}
