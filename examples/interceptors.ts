// Observe the loop with interceptors: the built-in logger and a custom async hook.
//
// Run: node examples/interceptors.ts
// Needs: OPENAI_API_KEY in .env.
import "dotenv/config";
import { z } from "zod";
import { AgentBuilder, type AgentInterceptor, loggingInterceptor, tool } from "../src/index.ts";

const multiply = tool({
  name: "multiply_numbers",
  description: "Multiply two numbers.",
  parameters: z.object({
    a: z.number().describe("First number."),
    b: z.number().describe("Second number."),
  }),
  execute: ({ a, b }) => a * b,
});

// Interceptors run after every model turn and after the tools for that turn.
// Returning a promise is supported: the loop waits for it before the next step,
// so this artificial delay applies backpressure to the whole run.
const metrics: AgentInterceptor = {
  async onStep(event) {
    const calls = event.toolCalls.map((call) => call.name).join(", ") || "none";
    const results =
      event.toolResults.map((result) => `${result.name}=${result.output}`).join(", ") || "none";

    console.log(
      `[metrics] iteration ${event.iteration} · phase ${event.step ?? "-"} · calls ${calls} · results ${results}`,
    );

    await new Promise((resolve) => setTimeout(resolve, 25));
  },
};

const agent = new AgentBuilder()
  .setName("Interceptor demo")
  .setInstructions("Use multiply_numbers for every multiplication.")
  .addTool(multiply)
  .addInterceptor(loggingInterceptor())
  .addInterceptor(metrics)
  .useOpenAI()
  .build();

const result = await agent.run("What is 12 * 4?");
console.log(`Final: ${result.finalOutput}`);
