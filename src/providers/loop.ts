import type { ExecutableTool } from "../tools/tool.ts";
import type { GenerateParams, GenerateResult, ToolCall } from "./provider.ts";

const MAX_ITERATIONS = 10;

export type GenerateStep = (params: GenerateParams) => Promise<GenerateResult>;

async function executeTool(tools: ExecutableTool[], call: ToolCall): Promise<string> {
  const tool = tools.find((candidate) => candidate.name === call.name);

  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${call.name}` });
  }

  try {
    const result = await tool.execute(call.arguments ? JSON.parse(call.arguments) : {});
    return typeof result === "string" ? result : JSON.stringify(result);
  } catch (error) {
    return JSON.stringify({ error: (error as Error).message });
  }
}

export async function runAgentLoop(
  params: GenerateParams,
  step: GenerateStep,
): Promise<GenerateResult> {
  const messages = [...params.messages];

  for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
    const result = await step({ ...params, messages });

    if (result.toolCalls.length === 0) {
      return { ...result, steps: iteration };
    }

    if (result.text) {
      messages.push({ type: "assistant", text: result.text });
    }

    for (const call of result.toolCalls) {
      messages.push({
        type: "tool_call",
        id: call.id,
        name: call.name,
        arguments: call.arguments,
      });

      const output = await executeTool(params.tools, call);

      messages.push({
        type: "tool_result",
        id: call.id,
        name: call.name,
        output,
      });
    }
  }

  throw new Error(`Provider: exceeded ${MAX_ITERATIONS} iterations without a final response`);
}
