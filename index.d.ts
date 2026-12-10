export declare const VERSION: string;
export declare const BASE_URLS: { global: string; cn: string };

export type TaskStatus = "queued" | "dispatching" | "pending" | "running" | "succeeded" | "failed" | "canceled";

export interface Reference {
  rank?: number;
  title?: string;
  url?: string;
  snippet?: string;
  source?: string;
  domain?: string;
  contentPlatform?: string;
  /** true = cited in the answer; false = found but not cited; absent = platform doesn't distinguish */
  cited?: boolean;
  publishTime?: string;
  author?: string;
}

export interface AgentStep {
  type: "thinking" | "search" | "tool";
  content?: string;
  summary?: string;
  name?: string;
  queries?: string[];
  results?: Array<Record<string, unknown>>;
}

export interface RawResult {
  taskId?: string;
  platform?: string;
  query?: string;
  success?: boolean;
  rawContent?: string;
  references?: Reference[];
  shareLink?: string;
  error?: string;
  elapsedMs?: string;
  completedAt?: string;
  priority?: number;
  thinking?: boolean;
  agentSteps?: AgentStep[];
  mediaCards?: Array<Record<string, unknown>>;
  [key: string]: unknown;
}

export interface Task {
  task_id: string;
  platform: string;
  query: string;
  status: TaskStatus;
  answer: string;
  result_json: string;
  share_link: string;
  error_code: string;
  error_message: string;
  created_at: number;
  updated_at: number;
  started_at: number;
  finished_at: number;
  monitor_date: string;
  priority: number;
  country: string;
  thinking: boolean;
  credits: number;
  raw_result?: RawResult;
}

export interface Platform {
  platform: string;
  region: "domestic" | "overseas";
  platform_status: "normal" | "degraded" | "maintenance" | string;
  p1_credits: number;
  p2_credits: number;
  has_stats: boolean;
  success_rate: number;
  p50_duration_seconds: number;
  sample_count: number;
  stats_updated_at: number;
}

export interface SubmitOptions {
  /** 1 = P1 priority (2x price), 2 = P2 standard (default) */
  priority?: 1 | 2;
  thinking?: boolean;
  /** ISO 3166-1 alpha-2, global platforms only */
  country?: string;
  /** YYYY-MM-DD */
  monitorDate?: string;
  /** 0–120: wait server-side for the result before returning */
  waitSeconds?: number;
}

export interface ListTasksFilters {
  page?: number;
  page_size?: number;
  start_time?: number;
  end_time?: number;
  platform?: string;
  status?: TaskStatus;
  keyword?: string;
}

export interface ClientOptions {
  /** defaults to process.env.MAXAEO_API_KEY */
  apiKey?: string;
  /** "global" = maxaeo.ai (default), "cn" = maxaeo.cn; the same key works on both */
  region?: "global" | "cn";
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export declare class MaxAEO {
  constructor(opts?: ClientOptions);
  readonly baseUrl: string;
  platforms(): Promise<Platform[]>;
  submit(platform: string, query: string, opts?: SubmitOptions): Promise<Task>;
  get(taskId: string): Promise<Task>;
  listTasks(filters?: ListTasksFilters): Promise<{ total: number; page: number; page_size: number; items: Task[] }>;
  cancel(taskId: string): Promise<Task>;
  retry(taskId: string): Promise<Task>;
  brand(endpoint: string, params?: Record<string, unknown>): Promise<any>;
  wait(taskId: string, opts?: { intervalMs?: number; timeoutMs?: number }): Promise<Task>;
  ask(platform: string, query: string, opts?: SubmitOptions & { timeoutMs?: number }): Promise<Task>;
  askMany(
    platforms: string | string[],
    queries: string | string[],
    opts?: SubmitOptions & { intervalMs?: number; timeoutMs?: number },
  ): Promise<Task[]>;
  static sources(task: Task, opts?: { citedOnly?: boolean }): Reference[];
  static searchQueries(task: Task): string[];
}

export interface Mention {
  mentioned: boolean;
  /** order of first appearance among the names that appear; null if not mentioned */
  rank: number | null;
  /** URLs (or titles) of sources whose title/url/snippet contains the name */
  sources: string[];
}
export declare function mentions(task: Task, names: string[]): Record<string, Mention>;

export declare class MaxAEOError extends Error {
  ret: number;
  messageZh: string;
  messageEn: string;
}
export declare class AuthenticationError extends MaxAEOError {}
export declare class InsufficientCreditsError extends MaxAEOError {}
export declare class RateLimitError extends MaxAEOError {}
export declare class PlatformUnavailableError extends MaxAEOError {}
export declare class TaskNotFoundError extends MaxAEOError {}
export declare class APIConnectionError extends Error {}

export default MaxAEO;
