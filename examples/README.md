# Examples

Run any file directly with Node 22.6+ (Node 24 is fine; it strips TypeScript
without a build step):

```bash
node examples/basic.ts
```

Most examples read a key from the repo's `.env`. The examples that use a
scripted provider or a local server need no model key of their own.

| File                 | What it shows                                                                | Needs               |
| -------------------- | ---------------------------------------------------------------------------- | ------------------- |
| `basic.ts`           | The smallest agent: one tool, one run, default provider detection.           | Any provider key    |
| `openai.ts`          | Explicit OpenAI provider and API key.                                        | `OPENAI_API_KEY`    |
| `anthropic.ts`       | Explicit Anthropic provider.                                                 | `ANTHROPIC_API_KEY` |
| `gemini.ts`          | Explicit Gemini provider with a model override.                              | `GEMINI_API_KEY`    |
| `tools.ts`           | Multiple tools, typed arguments, object results, and a tool that throws.     | `OPENAI_API_KEY`    |
| `stream.ts`          | Print every raw `AgentEvent` from `agent.stream()`.                          | `OPENAI_API_KEY`    |
| `streaming.ts`       | Typed event handling: step, done, error, aborted, plus `runId` and `seq`.    | `OPENAI_API_KEY`    |
| `interceptors.ts`    | The built-in logger and a custom async interceptor.                          | `OPENAI_API_KEY`    |
| `abort.ts`           | Cancel a run with `AbortController` and catch `AgentAbortError`.             | None                |
| `custom-provider.ts` | Implement `Provider`, run the loop, execute a tool, and notify interceptors. | None                |
| `live-run/`          | Complete Express + React app: start a run, stream events, and cancel it.     | `OPENAI_API_KEY`    |

## Run the complete live-run app

```bash
cd examples/live-run
npm install
npm run dev
```

Open <http://localhost:5173>. The app starts the Express server and Vite
together. The Cancel run button POSTs `/api/agent/:runId/stop`, and the SSE
stream receives the final `aborted` event.

## Notes

- The `.env` file is loaded by the provider examples with `dotenv/config`; the
  live-run app loads the repo-root `.env` explicitly.
- `npm run typecheck` covers `src`; examples run directly through Node's
  TypeScript stripping. The live-run app has its own typecheck and build.
- The SDK's `frontend/` docs are a separate Next.js app and are gitignored.
