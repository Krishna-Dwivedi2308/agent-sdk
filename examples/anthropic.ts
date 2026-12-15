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
  .useAnthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  .build();

const result = await agent.run("Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
console.log(`Completed in ${result.steps} step(s).`);
