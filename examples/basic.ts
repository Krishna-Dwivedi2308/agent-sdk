// The smallest useful agent: one tool, one run, and provider auto-detection.
//
// Run: node examples/basic.ts
// Needs: one provider key in .env (OPENAI_API_KEY, ANTHROPIC_API_KEY, or
// GEMINI_API_KEY / GOOGLE_API_KEY).
import "dotenv/config";
import { z } from "zod";
import { AgentBuilder, tool } from "../src/index.ts";

// tool() pairs a Zod schema with a function. The schema becomes the model's
// function signature; execute() only sees input that passed validation.
const historyFunFact = tool({
  name: "history_fun_fact",
  description: "Return a short, surprising fact about history.",
  parameters: z.object({
    topic: z.string().describe("The historical topic to return a fact about."),
  }),
  execute: ({ topic }) => `Sharks are older than trees. (asked about: ${topic})`,
});

// The builder validates the required name and instructions in build().
// useDefaultProvider() checks OPENAI_API_KEY, then ANTHROPIC_API_KEY, then
// GEMINI_API_KEY / GOOGLE_API_KEY.
const agent = new AgentBuilder()
  .setName("History tutor")
  .setInstructions("Answer history questions clearly. Use history_fun_fact when it helps.")
  .addTool(historyFunFact)
  // Optional: .setModel("gpt-4o") overrides the provider's default model.
  .useDefaultProvider()
  .build();

// run() drives the full loop and returns the final answer with a step count.
const result = await agent.run("Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
console.log(`Completed in ${result.steps} step(s).`);
