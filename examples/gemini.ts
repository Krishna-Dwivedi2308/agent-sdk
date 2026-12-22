// Explicit Gemini provider with a model override.
//
// Run: node examples/gemini.ts
// Needs: GEMINI_API_KEY (or GOOGLE_API_KEY) in .env.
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
  // useGemini() reads GEMINI_API_KEY or GOOGLE_API_KEY from the environment.
  // Pass { apiKey: "..." } to set the key in code instead.
  // GeminiProvider defaults to gemini-2.5-flash. Model availability depends on
  // the API project, so this example pins a current model explicitly.
  .setModel("gemini-3.5-flash")
  .useGemini()
  .build();

const result = await agent.run("Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
console.log(`Completed in ${result.steps} step(s).`);
