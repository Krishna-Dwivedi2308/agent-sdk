import "dotenv/config";
import { Agent, run } from "./agent/agent.ts";

const agent = new Agent({
  name: "History tutor",
  instructions: "Answer history questions clearly.",
});
console.log(agent);
const result = await run(agent, "Tell me something surprising about ancient life on Earth.");

console.log(result.finalOutput);
