// Multiple tools with typed inputs, structured results, and a failing tool.
//
// Run: node examples/tools.ts
// Needs: OPENAI_API_KEY in .env (or swap useOpenAI() for another provider).
import "dotenv/config";
import { z } from "zod";
import { AgentBuilder, tool } from "../src/index.ts";

// Every tool starts with a Zod schema. The model sees the schema as JSON Schema;
// execute() only receives values that survived Zod validation.
const add = tool({
  name: "add_numbers",
  description: "Add two numbers.",
  parameters: z.object({
    a: z.number().describe("First number."),
    b: z.number().describe("Second number."),
  }),
  execute: ({ a, b }) => a + b,
});

const multiply = tool({
  name: "multiply_numbers",
  description: "Multiply two numbers.",
  parameters: z.object({
    a: z.number().describe("First number."),
    b: z.number().describe("Second number."),
  }),
  execute: ({ a, b }) => a * b,
});

// Tool results do not have to be strings. The SDK JSON-stringifies objects before
// feeding them back to the model, which is why this returns a small record.
const priceOf = tool({
  name: "price_of",
  description: "Look up the price of one item.",
  parameters: z.object({
    item: z.enum(["coffee", "tea", "cake"]).describe("The item to price."),
  }),
  execute: ({ item }) => ({
    item,
    price: item === "coffee" ? 3.5 : item === "tea" ? 2.8 : 4.2,
    currency: "USD",
  }),
});

// A tool that always throws. The loop catches the error and returns
// { error: "..." } to the model instead of crashing the run.
const alwaysFails = tool({
  name: "always_fails",
  description: "Always throws. Use it to see how the SDK reports tool failures.",
  parameters: z.object({}),
  execute: () => {
    throw new Error("This tool failed on purpose.");
  },
});

const agent = new AgentBuilder()
  .setName("Shop calculator")
  .setInstructions("Use the tools for every number and price. If a tool fails, explain the error.")
  .addTool(add)
  .addTool(multiply)
  .addTool(priceOf)
  .addTool(alwaysFails)
  .useOpenAI()
  .build();

// Two coffees at 3.50 and one cake at 4.20: 11.20.
const order = await agent.run("Two coffees and one cake. What is the total?");
console.log("Order:", order.finalOutput);
console.log(`Steps: ${order.steps}`);

// A second run shows the error path. The model sees the thrown message as data
// and can explain it instead of the process throwing.
const failure = await agent.run("Call always_fails once, then explain what the error says.");
console.log("Failure run:", failure.finalOutput);
