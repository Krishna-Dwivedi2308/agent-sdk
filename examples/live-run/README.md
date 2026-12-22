# thoughtloop live-run example

A small Express server plus a Vite React UI. Start an agent with a prompt, watch
the loop stream in, and cancel it mid-run.

## Setup

```bash
cd examples/live-run
npm install
npm run dev
```

Open <http://localhost:5173>. The server loads the repo-root `.env`, so put
`OPENAI_API_KEY` there before starting a run. The local `.npmrc` installs dev
dependencies even when `NODE_ENV=production` is set in the shell.

## How it works

- `GET /api/agent?q=...` opens an SSE stream. The server creates a `runId` and
  an `AbortController`, sends a `start` event, then forwards every SDK event.
- `POST /api/agent/:runId/stop` aborts that controller and returns
  `{ stopped: true, runId }`.
- The agent loop stops and the SSE stream sends one `aborted` event, then
  closes. The UI captures the run id from `start`, so Cancel works immediately.
- Vite proxies `/api` to the Express server on port `8787`, so there is no CORS
  or second origin to configure in the browser.

## Scripts

```bash
npm run dev        # server + Vite together
npm run dev:server # Express only, port 8787
npm run dev:web    # Vite only, port 5173
npm run typecheck  # server + React
npm run build      # Vite production build
```

## Notes

- The run registry is in-memory. This is a test app; a multi-instance
  deployment needs a shared store and a pub/sub transport.
- `server.ts` runs directly on Node 24 via TypeScript type stripping.
- The server imports the SDK from `../../src/index.ts`, so changes to the SDK
  are picked up without building.
