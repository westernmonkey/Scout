export type AtsPlatform =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "workday"
  | "icims"
  | "taleo"
  | "smartrecruiters"
  | "bamboohr"
  | "workable"
  | "jobvite"
  | "recruitee"
  | "paylocity"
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
  experienceIndex?: number;
}

export interface MatchedField {
  field: DetectedField;
  profileKey: string;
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

export type QueueSource =
  | "simplify"
  | "jobright-feed"
  | "jobright-pm"
  | "jobright-swe"
  | "jobright-data"
  | "manual";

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
  postedAt?: string;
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
  postedAt?: string;
}

export interface QueuePreferences {
  includeKeywords: string[];
  excludeKeywords: string[];
  usOnly: boolean;
}

export interface ApplicationLogEntry {
  id: string;
  createdAt: string;
  company: string;
  role: string;
  jobUrl: string;
  ats: string;
  status: "filled" | "partial" | "review_needed" | "failed";
  filledCount: number;
  unmatchedCount: number;
}
