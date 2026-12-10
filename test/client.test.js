import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {
  MaxAEO, mentions, VERSION, AuthenticationError, InsufficientCreditsError,
  PlatformUnavailableError, TaskNotFoundError,
} from "../index.js";

let script = [], calls = [], server, base;
const ok = (ent) => ({ ret: 1, data: { ent } });
const err = (ret, zh = "错", en = "err") => ({ ret, msg: JSON.stringify({ zh, en }) });
const DONE = {
  task_id: "task_1", platform: "chatgpt", status: "succeeded", credits: 3,
  answer: "Try Salesforce or HubSpot. HubSpot is free to start.",
  raw_result: {
    references: [
      { title: "HubSpot CRM review", url: "https://a.com/hubspot", cited: true },
      { title: "Other", url: "https://b.com", cited: false },
      { title: "No flag", url: "https://c.com" },
    ],
    agentSteps: [{ type: "search", queries: ["best crm", "crm startup"] }, { type: "thinking" }, { type: "search", queries: ["best crm"] }],
  },
};

before(async () => {
  server = http.createServer((req, res) => {
    let b = "";
    req.on("data", (d) => (b += d)).on("end", () => {
      calls.push({ path: req.url, body: JSON.parse(b), auth: req.headers.authorization, ua: req.headers["user-agent"] });
      const [path, resp] = script.shift();
      assert.ok(req.url.endsWith(path), `${req.url} vs ${path}`);
      if (resp === "drop") return res.writeHead(502).end();
      res.writeHead(200, { "Content-Type": "text/plain" }).end(JSON.stringify(resp));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => { script = []; calls = []; });
const client = () => new MaxAEO({ apiKey: "k_test", baseUrl: base, maxRetries: 2, sleep: async () => {} });

test("missing key", () => {
  delete process.env.MAXAEO_API_KEY;
  assert.throws(() => new MaxAEO(), AuthenticationError);
});

test("region", () => {
  assert.match(new MaxAEO({ apiKey: "k", region: "cn" }).baseUrl, /^https:\/\/maxaeo\.cn\//);
  assert.match(new MaxAEO({ apiKey: "k" }).baseUrl, /^https:\/\/maxaeo\.ai\//);
});

test("platforms + headers", async () => {
  script = [["/platforms/get", ok({ items: [{ platform: "chatgpt" }] })]];
  assert.deepEqual(await client().platforms(), [{ platform: "chatgpt" }]);
  assert.deepEqual(calls[0].body, {});
  assert.equal(calls[0].auth, "Bearer k_test");
  assert.equal(calls[0].ua, `maxaeo-js/${VERSION}`);
});

test("submit maps camelCase options", async () => {
  script = [["/task/submit", ok({ task_id: "t", status: "queued" })]];
  await client().submit("chatgpt", "q", { thinking: true, monitorDate: "2026-12-10", waitSeconds: 5 });
  assert.deepEqual(calls[0].body, { platform: "chatgpt", query: "q", thinking: true, monitor_date: "2026-12-10", wait_seconds: 5 });
});

test("error types", async () => {
  for (const [ret, Cls] of [[1030, AuthenticationError], [1023, InsufficientCreditsError], [1029, PlatformUnavailableError], [1031, TaskNotFoundError]]) {
    script = [["/task/get", err(ret, "中文", "english")]];
    await assert.rejects(client().get("x"), (e) => e instanceof Cls && e.ret === ret && e.messageZh === "中文" && e.messageEn === "english");
  }
});

test("unknown submit outcome recovers instead of resubmitting", async () => {
  script = [
    ["/task/submit", err(-1)],
    ["/task/key/list", ok({ items: [{ task_id: "task_1" }] })],
    ["/task/get", ok({ task_id: "task_1", status: "queued" })],
  ];
  assert.equal((await client().submit("chatgpt", "q")).task_id, "task_1");
  assert.equal(calls.filter((c) => c.path.endsWith("/task/submit")).length, 1);
});

test("unknown outcome, not found, resubmits", async () => {
  script = [["/task/submit", "drop"], ["/task/key/list", ok({ items: [] })], ["/task/submit", ok({ task_id: "t2", status: "queued" })]];
  assert.equal((await client().submit("chatgpt", "q")).task_id, "t2");
});

test("rate limit retried, insufficient credits not", async () => {
  script = [["/task/submit", err(1025)], ["/task/submit", ok({ task_id: "t", status: "queued" })]];
  assert.equal((await client().submit("chatgpt", "q")).task_id, "t");
  script = [["/task/submit", err(1023)]];
  calls = [];
  await assert.rejects(client().submit("chatgpt", "q"), InsufficientCreditsError);
  assert.equal(calls.length, 1);
});

test("ask polls until done, waitSeconds defaults to 60", async () => {
  script = [["/task/submit", ok({ task_id: "task_1", status: "running" })], ["/task/get", ok({ task_id: "task_1", status: "running" })], ["/task/get", ok(DONE)]];
  assert.equal((await client().ask("chatgpt", "q")).status, "succeeded");
  assert.equal(calls[0].body.wait_seconds, 60);
});

test("askMany", async () => {
  script = [
    ["/task/submit", ok({ task_id: "a", status: "queued" })],
    ["/task/submit", ok({ task_id: "b", status: "queued" })],
    ["/task/get", ok({ task_id: "a", status: "succeeded" })],
    ["/task/get", ok({ task_id: "b", status: "running" })],
    ["/task/get", ok({ task_id: "b", status: "failed" })],
  ];
  assert.deepEqual((await client().askMany(["chatgpt", "doubao"], "q")).map((t) => t.status), ["succeeded", "failed"]);
});

test("helpers", () => {
  assert.equal(MaxAEO.sources(DONE).length, 3);
  assert.deepEqual(MaxAEO.sources(DONE, { citedOnly: true }).map((s) => s.url), ["https://a.com/hubspot", "https://c.com"]);
  assert.deepEqual(MaxAEO.searchQueries(DONE), ["best crm", "crm startup"]);
  const m = mentions(DONE, ["HubSpot", "Salesforce", "Pipedrive"]);
  assert.equal(m.Salesforce.rank, 1);
  assert.equal(m.HubSpot.rank, 2);
  assert.deepEqual(m.HubSpot.sources, ["https://a.com/hubspot"]);
  assert.deepEqual(m.Pipedrive, { mentioned: false, rank: null, sources: [] });
});

test("cli", async () => {
  const { run } = await import("../cli.js");
  process.env.MAXAEO_API_KEY = "k_test";
  process.env.MAXAEO_BASE_URL = base;
  try {
    script = [["/platforms/get", ok({ items: [{ platform: "chatgpt", region: "overseas", platform_status: "normal", p1_credits: 6, p2_credits: 3, has_stats: true, success_rate: 0.9, p50_duration_seconds: 40 }] })]];
    assert.equal(await run(["platforms"]), 0);
    script = [["/task/get", err(1030)]];
    assert.equal(await run(["get", "task_x"]), 1);
  } finally {
    delete process.env.MAXAEO_BASE_URL;
    delete process.env.MAXAEO_API_KEY;
  }
});
