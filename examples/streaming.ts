// Consume agent.stream() with typed event handling.
//
// Run: node examples/streaming.ts
// Needs: OPENAI_API_KEY in .env.
import "dotenv/config";
import { AgentBuilder } from "../src/index.ts";

const agent = new AgentBuilder()
  .setName("Stream demo")
  .setInstructions("Answer in a few short steps.")
  .useOpenAI()
  .build();

// Every event in one run shares the same runId. seq starts at 0 and increments
// in emission order, which is handy when several runs share one connection.
let seenRunId: string | undefined;
let stepCount = 0;

for await (const event of agent.stream("Count from one to three.")) {
  if (event.runId !== seenRunId) {
    seenRunId = event.runId;
    console.log(`run ${event.runId}`);
  }

  switch (event.type) {
    case "step":
      stepCount += 1;
      console.log(
        `  [${event.seq}] ${event.event.step ?? "UNKNOWN"}: ${event.event.stepText ?? ""}`,
      );

      for (const call of event.event.toolCalls) {
        console.log(`      -> ${call.name}(${call.arguments})`);
      }
      for (const result of event.event.toolResults) {
        console.log(`      <- ${result.name}: ${result.output}`);
      }
      break;

    case "done":
      console.log(`done in ${event.result.steps} steps: ${event.result.finalOutput}`);
      break;

    case "error":
      console.log(`error: ${event.message}`);
      break;

    case "aborted":
      // Not reached without a signal, but every stream consumer should handle it.
      console.log(`aborted: ${event.reason}`);
      break;
  }
}

console.log(`Observed ${stepCount} step events.`);
