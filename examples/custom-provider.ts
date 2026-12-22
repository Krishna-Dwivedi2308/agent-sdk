// Build a Provider from scratch.
//
// A provider owns the whole loop: it calls a model, executes the requested
// tools, notifies interceptors, and returns the final text. This example uses a
// scripted "model" so it runs without an API key.
//
// Run: node examples/custom-provider.ts
import { z } from "zod";
import {
  AgentAbortError,
  AgentBuilder,
  type AgentMessage,
  type GenerateParams,
  type GenerateResult,
  loggingInterceptor,
  type Provider,
  type StepEvent,
  type ToolCall,
  type ToolResultEvent,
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

async function notify(params: GenerateParams, event: StepEvent): Promise<void> {
  for (const interceptor of params.interceptors ?? []) {
    await interceptor.onStep?.(event);
  }
}

class ScriptedProvider implements Provider {
  readonly name = "scripted";
  readonly defaultModel = "scripted-1";

  async generate(params: GenerateParams): Promise<GenerateResult> {
    const messages: AgentMessage[] = [...params.messages];
    let steps = 0;
    let toolResult: ToolResultEvent | undefined;

    // A real provider would call the vendor here. This one has a two-turn script:
    // first request add_numbers, then return an OUTPUT.
    while (steps < 5) {
      steps += 1;

      if (params.signal?.aborted) {
        throw new AgentAbortError("Scripted provider aborted");
      }

      if (!toolResult) {
        const call: ToolCall = {
          id: "call-add-1",
          name: "add_numbers",
          arguments: JSON.stringify({ a: 20, b: 22 }),
        };
        const raw = JSON.stringify({ step: "TOOL_REQUEST", functionName: call.name });
        const stepText = "Call add_numbers with 20 and 22.";

        messages.push({ type: "assistant", text: raw });
        messages.push({
          type: "tool_call",
          id: call.id,
          name: call.name,
          arguments: call.arguments,
        });

        const executable = params.tools.find((candidate) => candidate.name === call.name);
        if (!executable) {
          throw new Error("add_numbers tool is missing");
        }

        // Forward the run's signal to the tool so it can stop long work.
        const output = await executable.execute(JSON.parse(call.arguments), {
          signal: params.signal,
        });
        const outputText = typeof output === "string" ? output : JSON.stringify(output);

        messages.push({ type: "tool_result", id: call.id, name: call.name, output: outputText });
        toolResult = { id: call.id, name: call.name, output: outputText };

        await notify(params, {
          iteration: steps,
          step: "TOOL_REQUEST",
          text: raw,
          stepText,
          toolCalls: [call],
          toolResults: [toolResult],
        });

        continue;
      }

      const finalText = `The sum of 20 and 22 is ${toolResult.output}.`;
      const raw = JSON.stringify({ step: "OUTPUT", text: finalText });

      await notify(params, {
        iteration: steps,
        step: "OUTPUT",
        text: raw,
        stepText: finalText,
        toolCalls: [],
        toolResults: [],
      });

      return { text: finalText, toolCalls: [], steps };
    }

    throw new Error("Scripted provider ran out of turns");
  }
}

const agent = new AgentBuilder()
  .setName("Scripted calculator")
  .setInstructions("Add 20 and 22.")
  .addTool(addNumbers)
  .addInterceptor(loggingInterceptor())
  .useProvider(new ScriptedProvider())
  .build();

// Agent.stream() adds its own interceptor, so the scripted provider's step
// notifications reach the stream as well as the logger.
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
