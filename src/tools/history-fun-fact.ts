import { z } from "zod";
import { tool } from "./tool.ts";

export const historyFunFact = tool({
  name: "history_fun_fact",
  description: "Return a short, surprising fact about history.",
  parameters: z.object({
    topic: z.string().describe("The historical topic to return a fact about."),
  }),
  execute: ({ topic }) => `Sharks are older than trees. (asked about: ${topic})`,
});
