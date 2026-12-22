// Print every raw event from agent.stream().
//
// Run: node examples/stream.ts
// Needs: OPENAI_API_KEY in .env.
// For typed event handling and a summary, see examples/streaming.ts.
import "dotenv/config";
import { z } from "zod";
import { AgentBuilder, tool } from "../src/index.ts";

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
  .setName("Calculator")
  .setInstructions("You are a calculator. Use add_numbers for addition.")
  .addTool(addNumbers)
  .useOpenAI()
  .build();

// agent.stream() emits step events and then one done, error, or aborted event.
// Every event is plain JSON, so you can forward it to a frontend as-is.
//
// A simple transport is Server-Sent Events from an HTTP handler:
//
//   res.writeHead(200, {
//     "Content-Type": "text/event-stream",
//     "Cache-Control": "no-cache",
//     Connection: "keep-alive",
//   });
//
//   for await (const event of agent.stream(prompt)) {
//     res.write(`event: agent\ndata: ${JSON.stringify(event)}\n\n`);
//   }
//
//   res.end();
//
// The browser consumes that with `new EventSource("/agent")`.
// The same JSON payloads also work over a WebSocket.
for await (const event of agent.stream("What is 2000 + 2000?")) {
  console.log(JSON.stringify(event, null, 2));
}
