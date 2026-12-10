# maxaeo — AI visibility API for Node.js

Ask **ChatGPT, Perplexity, Gemini, Claude, Copilot, Grok, Google AI Mode, Google AI Overviews, DeepSeek, Doubao (豆包), Tencent Yuanbao (元宝), Kimi, Qwen (千问)** and more a question **through their real web apps**, and get back the answer text, the sources they cite, the searches they ran and a share link, as JSON.

This is the official Node.js / TypeScript client for the [MaxAEO API](https://maxaeo.ai/ai-visibility-api/?utm_source=npm&utm_medium=sdk). Use it to track whether AI assistants recommend your brand (GEO / AEO / LLM visibility monitoring), to see which pages they cite, or to feed real AI answers into your own agent or dashboard.

- **Real web-app answers, not the model API.** What a user sees in chatgpt.com or doubao.com, including citations and web searches, which the official model APIs don't return.
- **Pay per answer, no subscription.** New accounts get **100 free credits**. ChatGPT costs 3 credits per answer (about $0.06). Failed and canceled tasks are free.
- **Zero dependencies.** Node 18.17+, ESM, TypeScript types included.
- Also available as a [hosted MCP server](https://maxaeo.ai/docs/developers/mcp/?utm_source=npm&utm_medium=sdk) and a [Python package](https://pypi.org/project/maxaeo/).

[中文说明在下面](#中文说明)

## Install

```bash
npm install maxaeo
export MAXAEO_API_KEY=...   # get one at https://maxaeo.ai/developers/?utm_source=npm&utm_medium=sdk
```

## Quick start

```js
import { MaxAEO, mentions } from "maxaeo";

const client = new MaxAEO(); // reads MAXAEO_API_KEY

const task = await client.ask("chatgpt", "best CRM for a 10-person startup");
console.log(task.status);                 // succeeded / failed / canceled
console.log(task.answer.slice(0, 500));   // the answer as Markdown

for (const src of MaxAEO.sources(task, { citedOnly: true })) {
  console.log(src.title, src.url);        // pages the answer cites
}
console.log(MaxAEO.searchQueries(task));  // what ChatGPT searched for before answering
console.log(mentions(task, ["HubSpot", "Salesforce", "Pipedrive"]));
// { HubSpot: { mentioned: true, rank: 1, sources: [...] }, ... }
```

Ask several platforms and questions at once (submitted together, polled together):

```js
const tasks = await client.askMany(
  ["chatgpt", "perplexity", "gemini", "google-ai-mode"],
  ["best CRM for a 10-person startup", "HubSpot alternatives"],
);
for (const t of tasks) {
  const m = mentions(t, ["YourBrand"]).YourBrand;
  console.log(t.platform, t.query, m.mentioned ? "mentioned" : "-");
}
```

Lower-level calls map one-to-one to the [API endpoints](https://maxaeo.ai/docs/developers/api/?utm_source=npm&utm_medium=sdk):

| Method | Endpoint | Cost |
|---|---|---|
| `client.platforms()` | `/platforms/get`: platform IDs, prices, status, 24h success rate | free |
| `client.submit(platform, query, { priority, thinking, country, waitSeconds })` | `/task/submit` | charged on success |
| `client.get(taskId)` | `/task/get` | free |
| `client.wait(taskId)` | polls `/task/get` until done | free |
| `client.listTasks({ keyword, status, start_time, ... })` | `/task/key/list` | free |
| `client.cancel(taskId)` / `client.retry(taskId)` | `/task/cancel`, `/task/retry` | free / charged on success |
| `client.brand("list_brands")` and other brand endpoints | `/brand/<endpoint>`: your MaxAEO dashboard data (OAuth `brand:read`) | free |

`submit()` is safe against double charging: if the network drops or the server returns `-1`, it looks the task up by query text before submitting again.

Errors are typed: `AuthenticationError` (1030), `InsufficientCreditsError` (1023), `RateLimitError` (1024/1025), `PlatformUnavailableError` (1029), `TaskNotFoundError` (1031), all subclasses of `MaxAEOError` with `.ret` and `.messageEn`.

## Command line

```bash
npx maxaeo platforms
maxaeo ask "best CRM for a 10-person startup" -p chatgpt,perplexity --brand HubSpot,Salesforce
maxaeo ask "适合小团队的 CRM 有哪些" -p doubao,deepseek,yuanbao --brand 纷享销客 --no-answer
maxaeo get task_xxxxxxxx --json
```

## Platforms

`chatgpt`, `perplexity`, `gemini`, `claude`, `copilot`, `grok`, `google-ai-mode`, `google-ai-overview`, `doubao`, `deepseek`, `yuanbao`, `kimi`, `qianwen`, `wenxin`, `zhipu`, `xunfei`, `metaso`, `xiaohongshu`. Call `client.platforms()` for the live list, prices and success rates.

## Links

- Product page: https://maxaeo.ai/ai-visibility-api/?utm_source=npm&utm_medium=sdk
- API docs: https://maxaeo.ai/docs/developers/?utm_source=npm&utm_medium=sdk
- Pricing: https://maxaeo.ai/developers/pricing?utm_source=npm&utm_medium=sdk ($20 = 1,000 credits)
- Support: support@maxaeo.ai

---

## 中文说明

`maxaeo` 是 [MaxAEO 开放 API](https://maxaeo.cn/ai-visibility-api/?utm_source=npm&utm_medium=sdk) 的官方 Node.js / TypeScript 客户端：用代码向**豆包、DeepSeek、腾讯元宝、Kimi、千问、文心一言、智谱清言、讯飞星火、秘塔、小红书点点**以及 ChatGPT、Perplexity、Gemini 等平台提问，拿到**网页端真实回答**原文、引用来源、AI 搜了哪些词和分享链接（JSON）。

- **网页端真实采集，不是调官方模型 API**：用户在豆包、DeepSeek 网页里看到的回答和引用来源，官方模型 API 拿不到这些。
- **按次计费，没有订阅**：新账号送 **100 点**；国内站 ¥100 = 1000 点，豆包、DeepSeek、元宝每次 3 点。失败和取消不扣点。
- 适合做品牌在 AI 搜索里的提及率监测（GEO / AEO）、看 AI 引用了哪些网页、把真实 AI 回答接进自己的 Agent 或报表。也可以用[远程 MCP](https://maxaeo.cn/docs/developers/mcp/?utm_source=npm&utm_medium=sdk) 接进 Claude、Cursor 等工具。

```bash
npm install maxaeo
export MAXAEO_API_KEY=...        # 在 https://maxaeo.cn/developers/ 创建
export MAXAEO_REGION=cn          # 走 maxaeo.cn；同一个 Key 两个站都能用
```

```js
import { MaxAEO, mentions } from "maxaeo";

const client = new MaxAEO({ region: "cn" });
const tasks = await client.askMany(["doubao", "deepseek", "yuanbao"], "适合小团队的 CRM 有哪些");
for (const t of tasks) {
  console.log(t.platform, mentions(t, ["纷享销客", "销售易"]));
  for (const s of MaxAEO.sources(t, { citedOnly: true }).slice(0, 5)) console.log("  ", s.title, s.url);
}
```

命令行：`npx maxaeo --region cn ask "适合小团队的 CRM 有哪些" -p doubao,deepseek --brand 纷享销客`

中文文档：https://maxaeo.cn/docs/developers/?utm_source=npm&utm_medium=sdk · 充值与价格：https://maxaeo.cn/developers/pricing?utm_source=npm&utm_medium=sdk

## License

MIT
