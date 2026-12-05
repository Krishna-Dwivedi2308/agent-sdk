import "dotenv/config";
import { AgentBuilder } from "./agent/agent-builder.ts";

const agent = new AgentBuilder()
  .setName("History tutor")
  .setInstructions("Answer history questions clearly.")
  .setModel("gpt-4o")
  .build();

const result = await agent.run("Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
