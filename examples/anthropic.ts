// Explicit Anthropic provider.
//
// Run: node examples/anthropic.ts
// Needs: ANTHROPIC_API_KEY in .env.
import "dotenv/config";
import { z } from "zod";
import { AgentBuilder, tool } from "../src/index.ts";

const historyFunFact = tool({
  name: "history_fun_fact",
  description: "Return a short, surprising fact about history.",
  parameters: z.object({
    topic: z.string().describe("The historical topic to return a fact about."),
  }),
  execute: ({ topic }) => `Sharks are older than trees. (asked about: ${topic})`,
});

const agent = new AgentBuilder()
  .setName("History tutor")
  .setInstructions("Answer history questions clearly. Use history_fun_fact when it helps.")
  .addTool(historyFunFact)
  // useAnthropic() reads ANTHROPIC_API_KEY from the environment. Pass
  // { apiKey: "sk-ant-..." } to set the key in code instead.
  // AnthropicProvider defaults to claude-sonnet-5-5; add .setModel(...) before
  // build() to choose another Claude model.
  .useAnthropic()
  .build();

const result = await agent.run("Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
console.log(`Completed in ${result.steps} step(s).`);
