// Build a Provider from scratch.
//
// A provider translates the SDK's request into a vendor call. The pipeline
// loop, tool execution, and interceptor notifications are handled by
// runAgentLoop. This example uses a scripted model, so it runs without an API
// key.
//
// Run: node examples/custom-provider.ts
import { z } from "zod";
import {
  AgentBuilder,
  type GenerateParams,
  type GenerateResult,
  loggingInterceptor,
  type Provider,
  runAgentLoop,
  type ToolCall,
  tool,
} from "../src/index.ts";

const addNumbers = tool({
  name: "add_numbers",
  description: "Add two numbers.",
  parameters: z.object({
    a: z.number().describe("First number."),
    b: z.number().describe("Second number."),
  }),
  execute: ({ a, b }) => a + b,
});

class ScriptedProvider implements Provider {
  readonly name = "scripted";
  readonly defaultModel = "scripted-1";

  generate(params: GenerateParams): Promise<GenerateResult> {
    // runAgentLoop executes tools, appends tool_call/tool_result messages,
    // notifies interceptors, and stops when the model emits an OUTPUT step.
    return runAgentLoop(params, (stepParams) => Promise.resolve(this.generateStep(stepParams)));
  }

  private generateStep(params: GenerateParams): GenerateResult {
    // A real provider calls the vendor here and forwards params.signal.
    const lastToolResult = params.messages.find((message) => message.type === "tool_result");
    const toolOutput = lastToolResult?.type === "tool_result" ? lastToolResult.output : undefined;

    if (toolOutput === undefined) {
      const call: ToolCall = {
        id: "call-add-1",
        name: "add_numbers",
        arguments: JSON.stringify({ a: 20, b: 22 }),
      };

      return {
        text: JSON.stringify({
          step: "TOOL_REQUEST",
          functionName: call.name,
          text: "Call add_numbers with 20 and 22.",
        }),
        toolCalls: [call],
      };
    }

    const finalText = `The sum of 20 and 22 is ${toolOutput}.`;

    return {
      text: JSON.stringify({ step: "OUTPUT", text: finalText }),
      toolCalls: [],
    };
  }
}

const agent = new AgentBuilder()
  .setName("Scripted calculator")
  .setInstructions("Add 20 and 22.")
  .addTool(addNumbers)
  .addInterceptor(loggingInterceptor())
  .useProvider(new ScriptedProvider())
  .build();

// Agent.stream() adds its own interceptor, so the loop's step notifications
// reach the stream as well as the logger.
for await (const event of agent.stream("Add 20 and 22.")) {
  if (event.type === "step") {
    console.log(`[stream] ${event.event.step} -> ${event.event.stepText ?? ""}`);
  } else if (event.type === "done") {
    console.log(`[stream] done: ${event.result.finalOutput}`);
  } else if (event.type === "aborted") {
    console.log(`[stream] aborted: ${event.reason}`);
  } else {
    console.log(`[stream] error: ${event.message}`);
  }
}
