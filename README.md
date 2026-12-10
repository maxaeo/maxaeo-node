# maxaeo — AI visibility API for Node.js

Ask **ChatGPT, Perplexity, Gemini, Claude, Copilot, Grok, Google AI Mode and Google AI Overviews** a question **through their real web apps**, and get back the answer text, the sources they cite, the searches they ran and a share link, as JSON.

This is the official Node.js / TypeScript client for the [MaxAEO API](https://maxaeo.ai/ai-visibility-api/?utm_source=npm&utm_medium=sdk). Use it to track whether AI assistants recommend your brand (GEO / AEO / LLM visibility monitoring), to see which pages they cite, or to feed real AI answers into your own agent or dashboard.

- **Real web-app answers, not the model API.** What a user sees in chatgpt.com or perplexity.ai, including citations and web searches, which the official model APIs don't return.
- **Pay per answer, no subscription.** New accounts get **100 free credits**. ChatGPT costs 3 credits per answer (about $0.06). Failed and canceled tasks are free.
- **Zero dependencies.** Node 18.17+, ESM, TypeScript types included.
- Also available as a [hosted MCP server](https://maxaeo.ai/docs/developers/mcp/?utm_source=npm&utm_medium=sdk) and a [Python package](https://pypi.org/project/maxaeo/).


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
maxaeo ask "HubSpot alternatives" -p google-ai-mode,gemini --brand YourBrand --no-answer
maxaeo get task_xxxxxxxx --json
```

## Platforms

`chatgpt`, `perplexity`, `gemini`, `claude`, `copilot`, `grok`, `google-ai-mode`, `google-ai-overview`. Call `client.platforms()` for the live list and prices.

## Links

- Product page: https://maxaeo.ai/ai-visibility-api/?utm_source=npm&utm_medium=sdk
- API docs: https://maxaeo.ai/docs/developers/?utm_source=npm&utm_medium=sdk
- Pricing: https://maxaeo.ai/developers/pricing?utm_source=npm&utm_medium=sdk ($20 = 1,000 credits)
- Support: support@maxaeo.ai

## License

MIT
