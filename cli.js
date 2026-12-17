#!/usr/bin/env node
// maxaeo platforms | maxaeo ask "<question>" -p chatgpt,perplexity --brand X | maxaeo get <task_id>
import { parseArgs } from "node:util";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MaxAEO, MaxAEOError, APIConnectionError, mentions, VERSION } from "./index.js";

const SIGNUP = "New accounts get 100 free credits: https://maxaeo.ai/developers/?utm_source=npm&utm_medium=sdk";
const HELP = `maxaeo ${VERSION}: ask ChatGPT, Perplexity, Gemini, Google AI Mode and more through their real web apps.
Needs MAXAEO_API_KEY. ${SIGNUP}

  maxaeo platforms [--json]
  maxaeo ask "<question>" [-p chatgpt,perplexity] [--brand A,B] [--p1] [--thinking] [--country US] [--no-answer] [--json]
  maxaeo get <task_id> [--brand A,B] [--json]`;

function printTask(t, brands, showAnswer = true) {
  let head = `[${t.platform}] ${t.status}`;
  if (t.status === "succeeded") head += ` · ${t.credits} credits`;
  else if (t.error_code) {
    // The API may word the message in Chinese; on the global site only the code is shown then.
    const global = (process.env.MAXAEO_REGION || "global").toLowerCase() === "global";
    head += ` · ${t.error_code}` + (t.error_message && !(global && /[\u4e00-\u9fff]/.test(t.error_message)) ? `: ${t.error_message}` : "");
  }
  console.log(head);
  if (t.status !== "succeeded") return;
  if (brands.length) {
    for (const [name, m] of Object.entries(mentions(t, brands))) {
      console.log(`  ${name}: ${m.mentioned ? `#${m.rank} in answer` : "not mentioned"}${m.sources.length ? `, in ${m.sources.length} source(s)` : ""}`);
    }
  }
  const searched = MaxAEO.searchQueries(t);
  if (searched.length) console.log("  searched: " + searched.slice(0, 6).join(" | "));
  for (const r of MaxAEO.sources(t, { citedOnly: true }).slice(0, 8)) {
    console.log(`  - ${r.title || r.domain || ""} ${r.url || ""}`.trimEnd());
  }
  if (showAnswer) console.log("\n" + (t.answer || "") + "\n");
}

async function main(argv) {
  const { values: o, positionals: pos } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      platforms: { type: "string", short: "p", default: "chatgpt" },
      brand: { type: "string" },
      region: { type: "string" },
      country: { type: "string" },
      p1: { type: "boolean" },
      thinking: { type: "boolean" },
      "no-answer": { type: "boolean" },
      json: { type: "boolean" },
      version: { type: "boolean", short: "v" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (o.version) return console.log(VERSION), 0;
  const [cmd, arg] = pos;
  if (o.help || !cmd) return console.log(HELP), cmd ? 0 : 1;
  const client = new MaxAEO({ region: o.region });
  const brands = (o.brand || "").split(",").map((s) => s.trim()).filter(Boolean);

  if (cmd === "platforms") {
    const items = await client.platforms();
    if (o.json) return console.log(JSON.stringify(items, null, 2)), 0;
    for (const it of items) {
      const stat = it.has_stats ? `${Math.round(it.success_rate * 100)}% ok, p50 ${it.p50_duration_seconds}s` : "no stats yet";
      console.log(`${it.platform.padEnd(20)} ${(it.region || "").padEnd(9)} ${it.platform_status.padEnd(12)} P2 ${String(it.p2_credits).padStart(3)} cr  P1 ${String(it.p1_credits).padStart(3)} cr  ${stat}`);
    }
    return 0;
  }
  if (cmd === "ask") {
    if (!arg) return console.error("usage: maxaeo ask \"<question>\" -p chatgpt"), 1;
    const platforms = o.platforms.split(",").map((s) => s.trim()).filter(Boolean);
    const opts = {};
    if (o.p1) opts.priority = 1;
    if (o.thinking) opts.thinking = true;
    if (o.country) opts.country = o.country;
    console.error(`Asking ${platforms.join(", ")} … (usually 30 s – 3 min)`);
    const tasks = await client.askMany(platforms, arg, opts);
    if (o.json) return console.log(JSON.stringify(tasks, null, 2)), 0;
    for (const t of tasks) {
      if (!["succeeded", "failed", "canceled"].includes(t.status)) {
        console.log(`[${t.platform}] still ${t.status}; check later: maxaeo get ${t.task_id}`);
      } else printTask(t, brands, !o["no-answer"]);
    }
    return 0;
  }
  if (cmd === "get") {
    if (!arg) return console.error("usage: maxaeo get <task_id>"), 1;
    const t = await client.get(arg);
    if (o.json) console.log(JSON.stringify(t, null, 2));
    else printTask(t, brands);
    return 0;
  }
  console.error(HELP);
  return 1;
}

export async function run(argv) {
  try {
    return await main(argv);
  } catch (e) {
    if (e instanceof MaxAEOError) {
      console.error(`Error ${e.ret}: ${e.messageEn}`);
      if (e.ret === 1030) console.error(SIGNUP);
      return 1;
    }
    if (e instanceof APIConnectionError) {
      console.error(`Connection error: ${e.message}`);
      return 1;
    }
    throw e;
  }
}

const isMain = (() => {
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (isMain) {
  run(process.argv.slice(2)).then((code) => process.exit(code));
}
