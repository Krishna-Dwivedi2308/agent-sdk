import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import { z } from "zod";
import { AgentBuilder, tool } from "../../src/index.ts";

// The SDK's provider reads OPENAI_API_KEY from the environment. This example
// lives in examples/live-run/, so load the repo-root .env explicitly.
const rootEnv = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const addNumbers = tool({
  name: "add_numbers",
  description: "Add two numbers and return their sum.",
  parameters: z.object({
    a: z.number().describe("The first number."),
    b: z.number().describe("The second number."),
  }),
  execute: ({ a, b }) => a + b,
});

const agent = new AgentBuilder()
  .setName("Test agent")
  .setInstructions("You are a helpful assistant. Use add_numbers for arithmetic.")
  .addTool(addNumbers)
  .useOpenAI()
  .build();

const app = express();
const port = Number(process.env.PORT ?? 8787);

// Active runs. One controller can stop one agent.stream() call. This is
// process-local; a real deployment would use a shared store.
const runs = new Map<string, AbortController>();

app.use((request, response, next) => {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (request.method === "OPTIONS") {
    response.sendStatus(204);
    return;
  }

  next();
});

app.get("/api/health", (_request, response) => {
  response.json({
    ok: true,
    provider: agent.provider.name,
    model: agent.model,
  });
});

// GET /api/agent?q=... - open one SSE stream and run the agent.
app.get("/api/agent", async (request, response) => {
  const prompt =
    typeof request.query.q === "string" && request.query.q.trim()
      ? request.query.q
      : "What is 17 + 25?";

  // Register before the first model call so the stop endpoint works immediately.
  const runId = randomUUID();
  const controller = new AbortController();
  runs.set(runId, controller);

  // establishing the SSE connection
  response.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });
  response.flushHeaders(); //forces the headers to be sent without waiting for the first event - node may sometimes buffer the headers to be sent later wiith the first response body data

  let finished = false;

  // If the browser goes away, cancel the in-flight provider request too.
  response.on("close", () => {
    if (!finished) {
      controller.abort("Client disconnected");
    }
  });

  const send = (data: unknown) => {
    if (!finished && !response.writableEnded) {
      response.write(`event: agent\ndata: ${JSON.stringify(data)}\n\n`);
    }
  };

  // The client needs the run id before the first model step so Cancel works.
  send({ type: "start", runId });

  try {
    // The signal cancels the model request and is checked between loop steps.
    for await (const event of agent.stream(prompt, {
      signal: controller.signal,
      runId,
    })) {
      send(event);
    }
  } catch (error) {
    send({
      type: "error",
      runId,
      seq: 0,
      timestamp: Date.now(),
      message: (error as Error).message,
    });
  } finally {
    finished = true;
    runs.delete(runId);
    response.end();
  }
});

// POST /api/agent/:runId/stop - the Cancel button calls this.
app.post("/api/agent/:runId/stop", (request, response) => {
  const runId = request.params.runId;
  const controller = runs.get(runId);

  if (!controller) {
    response.status(404).json({ error: "Unknown or finished run", runId });
    return;
  }

  controller.abort("Stopped by user");
  response.json({ stopped: true, runId });
});

if (!process.env.OPENAI_API_KEY) {
  console.warn("OPENAI_API_KEY is not set. Add it to the repo-root .env before starting a run.");
}

app.listen(port, () => {
  console.log(`API:  http://localhost:${port}/api/agent?q=What%20is%2017%20%2B%2025%3F`);
  console.log(`Stop: curl -X POST http://localhost:${port}/api/agent/<runId>/stop`);
});
