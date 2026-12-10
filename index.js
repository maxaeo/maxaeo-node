// MaxAEO API client: ask ChatGPT, Perplexity, Gemini, DeepSeek, Doubao and other AI
// platforms through their real web apps; get the answer and the sources they cite.
// Docs: https://maxaeo.ai/docs/developers/  ·  中文文档: https://maxaeo.cn/docs/developers/

export const VERSION = "0.1.0";

export const BASE_URLS = {
  global: "https://maxaeo.ai/geoapi/geodata/developer",
  cn: "https://maxaeo.cn/geoapi/geodata/developer",
};
const TERMINAL = new Set(["succeeded", "failed", "canceled"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class MaxAEOError extends Error {
  constructor(ret, message, messageEn) {
    super(`ret=${ret}: ${messageEn || message}`);
    this.name = "MaxAEOError";
    this.ret = ret;
    this.messageZh = message;
    this.messageEn = messageEn || message;
  }
}
export class AuthenticationError extends MaxAEOError {}
export class InsufficientCreditsError extends MaxAEOError {}
export class RateLimitError extends MaxAEOError {}
export class PlatformUnavailableError extends MaxAEOError {}
export class TaskNotFoundError extends MaxAEOError {}
export class APIConnectionError extends Error {
  constructor(message) {
    super(message);
    this.name = "APIConnectionError";
  }
}

const ERRORS = {
  1030: AuthenticationError,
  1023: InsufficientCreditsError,
  1024: RateLimitError,
  1025: RateLimitError,
  1029: PlatformUnavailableError,
  1031: TaskNotFoundError,
};

function toError(ret, msg) {
  let zh = String(msg ?? "");
  let en = zh;
  try {
    const p = JSON.parse(msg); // msg is a JSON string: {"zh": ..., "en": ...}
    if (p && typeof p === "object") {
      zh = p.zh || zh;
      en = p.en || zh;
    }
  } catch {}
  const Cls = ERRORS[ret] || MaxAEOError;
  const e = new Cls(ret, zh, en);
  e.name = Cls.name;
  return e;
}

export class MaxAEO {
  /**
   * @param {object} [opts]
   * @param {string} [opts.apiKey] defaults to process.env.MAXAEO_API_KEY
   * @param {"global"|"cn"} [opts.region] maxaeo.ai (default) or maxaeo.cn; the same key works on both
   * @param {string} [opts.baseUrl]
   * @param {number} [opts.timeoutMs=30000]
   * @param {number} [opts.maxRetries=3]
   */
  constructor(opts = {}) {
    const env = typeof process !== "undefined" ? process.env : {};
    this.apiKey = (opts.apiKey || env.MAXAEO_API_KEY || "").trim();
    if (!this.apiKey) {
      throw new AuthenticationError(
        1030,
        "缺少 API Key：传 apiKey 或设置环境变量 MAXAEO_API_KEY。新账号送 100 点：https://maxaeo.cn/developers/",
        "Missing API key: pass apiKey or set MAXAEO_API_KEY. New accounts get 100 free credits: https://maxaeo.ai/developers/",
      );
    }
    const region = (opts.region || env.MAXAEO_REGION || "global").toLowerCase();
    if (!BASE_URLS[region]) throw new Error(`region must be one of ${Object.keys(BASE_URLS).join(", ")}`);
    this.baseUrl = (opts.baseUrl || env.MAXAEO_BASE_URL || BASE_URLS[region]).replace(/\/+$/, "");
    this.timeoutMs = opts.timeoutMs ?? 30000;
    this.maxRetries = opts.maxRetries ?? 3;
    this.sleep = opts.sleep || sleep; // injectable for tests
  }

  async _post(path, body, timeoutMs = this.timeoutMs) {
    let resp;
    try {
      resp = await fetch(this.baseUrl + path, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "User-Agent": `maxaeo-js/${VERSION}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      throw new APIConnectionError(`${e.name}: ${e.message}`);
    }
    if (resp.status !== 200) throw new APIConnectionError(`HTTP ${resp.status} from ${path}`);
    let data;
    try {
      data = JSON.parse(await resp.text()); // Content-Type may be text/plain
    } catch {
      throw new APIConnectionError(`non-JSON response from ${path}`);
    }
    if (data.ret !== 1) throw toError(data.ret, data.msg);
    return data.data.ent;
  }

  async _read(path, body) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this._post(path, body);
      } catch (e) {
        const retryable = e instanceof APIConnectionError || e.ret === -1;
        if (!retryable || attempt >= this.maxRetries) throw e;
        await this.sleep(1000 * 2 ** attempt);
      }
    }
  }

  /** Platforms with price (credits), status and last-24h success rate. */
  async platforms() {
    return (await this._read("/platforms/get", {})).items || [];
  }

  /**
   * Submit one question to one platform. Returns the task (usually `queued`).
   * If the outcome is unknown (network error or ret=-1) it looks the task up by query
   * text before submitting again, so one call is never charged twice.
   */
  async submit(platform, query, opts = {}) {
    const body = { platform, query };
    const fields = { priority: "priority", thinking: "thinking", country: "country", monitorDate: "monitor_date", waitSeconds: "wait_seconds" };
    for (const [k, f] of Object.entries(fields)) {
      if (opts[k] !== undefined && opts[k] !== null) body[f] = opts[k];
    }
    const timeoutMs = this.timeoutMs + ((body.wait_seconds || 0) + 15) * 1000;
    const started = Math.floor(Date.now() / 1000) - 60;
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await this._post("/task/submit", body, timeoutMs);
      } catch (e) {
        if (e instanceof RateLimitError) {
          if (attempt >= this.maxRetries) throw e;
          await this.sleep(15000 * 2 ** attempt);
          continue;
        }
        if (e instanceof MaxAEOError && e.ret !== -1) throw e;
        if (e instanceof APIConnectionError && attempt >= this.maxRetries) throw e;
      }
      const found = (await this._read("/task/key/list", {
        keyword: query.trim().slice(0, 256), platform, start_time: started, page_size: 5,
      })).items || [];
      if (found.length) return this.get(found[0].task_id);
      await this.sleep(1000 * 2 ** attempt);
    }
    throw new APIConnectionError("submit failed after retries; no task was created");
  }

  /** Latest status and, once succeeded, the answer and sources. Free. */
  get(taskId) {
    return this._read("/task/get", { task_id: taskId });
  }

  /** Tasks submitted with this key, newest first. */
  listTasks(filters = {}) {
    return this._read("/task/key/list", filters);
  }

  /** Cancel a task still in the queue (not charged). Check the returned status. */
  cancel(taskId) {
    return this._read("/task/cancel", { task_id: taskId });
  }

  /** Retry a task that failed with error_code crawl_failed (within 7 days). */
  retry(taskId) {
    return this._read("/task/retry", { task_id: taskId });
  }

  /** Brand Data API (OAuth token with brand:read), e.g. brand("list_brands"). */
  brand(endpoint, params = {}) {
    return this._read("/brand/" + endpoint, params);
  }

  /** Poll until the task is succeeded, failed or canceled. */
  async wait(taskId, { intervalMs = 15000, timeoutMs = 900000 } = {}) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const task = await this.get(taskId);
      if (TERMINAL.has(task.status)) return task;
      if (Date.now() >= deadline) {
        throw new Error(`task ${taskId} still ${task.status} after ${timeoutMs}ms; call wait() again later`);
      }
      await this.sleep(intervalMs);
    }
  }

  /** Submit and wait for the final result. Check task.status. */
  async ask(platform, query, opts = {}) {
    const { timeoutMs = 900000, ...submitOpts } = opts;
    if (submitOpts.waitSeconds === undefined) submitOpts.waitSeconds = 60;
    const task = await this.submit(platform, query, submitOpts);
    if (TERMINAL.has(task.status)) return task;
    return this.wait(task.task_id, { timeoutMs });
  }

  /** Every query on every platform, submitted together and polled together. */
  async askMany(platforms, queries, opts = {}) {
    const { intervalMs = 15000, timeoutMs = 1800000, ...submitOpts } = opts;
    const ps = typeof platforms === "string" ? [platforms] : [...platforms];
    const qs = typeof queries === "string" ? [queries] : [...queries];
    const tasks = [];
    for (const q of qs) for (const p of ps) tasks.push(await this.submit(p, q, submitOpts));
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const pending = tasks.map((t, i) => (TERMINAL.has(t.status) ? -1 : i)).filter((i) => i >= 0);
      if (!pending.length || Date.now() >= deadline) return tasks;
      await this.sleep(intervalMs);
      for (const i of pending) tasks[i] = await this.get(tasks[i].task_id);
    }
  }

  /** Sources the platform showed; citedOnly keeps those cited in the answer. */
  static sources(task, { citedOnly = false } = {}) {
    const refs = task?.raw_result?.references || [];
    return citedOnly ? refs.filter((r) => r.cited !== false) : refs;
  }

  /** Web searches the AI ran before answering. */
  static searchQueries(task) {
    const out = [];
    for (const s of task?.raw_result?.agentSteps || []) {
      if (s.type === "search") for (const q of s.queries || []) if (!out.includes(q)) out.push(q);
    }
    return out;
  }
}

/** Where each name first appears in the answer (rank among names found) and which sources mention it. */
export function mentions(task, names) {
  const answer = (task?.answer || "").toLowerCase();
  const refs = MaxAEO.sources(task);
  const found = {};
  for (const name of names) {
    const n = name.toLowerCase();
    const pos = answer.indexOf(n);
    const sources = refs
      .filter((r) => ["title", "url", "domain", "source", "snippet"].map((k) => r[k] || "").join(" ").toLowerCase().includes(n))
      .map((r) => r.url || r.title);
    found[name] = { mentioned: pos >= 0, rank: null, sources, _pos: pos };
  }
  Object.entries(found)
    .filter(([, v]) => v.mentioned)
    .sort((a, b) => a[1]._pos - b[1]._pos)
    .forEach(([k], i) => (found[k].rank = i + 1));
  for (const v of Object.values(found)) delete v._pos;
  return found;
}

export default MaxAEO;
