import type { AgentMessage, Provider } from "../providers/provider.ts";
import { type Tool, toToolDefinition } from "../tools/tool.ts";

export interface AgentConfig {
  name: string;
  instructions: string;
  model?: string;
  tools?: Tool[];
  provider: Provider;
}

const MAX_ITERATIONS = 10;

export interface RunResult {
  finalOutput: string;
  steps: number;
}

export class Agent {
  readonly name: string;
  readonly instructions: string;
  readonly model: string;
  readonly tools: Tool[];
  readonly provider: Provider;

  constructor(config: AgentConfig) {
    this.name = config.name;
    this.instructions = config.instructions;
    this.model = config.model ?? config.provider.defaultModel;
    this.tools = config.tools ?? [];
    this.provider = config.provider;
  }

  private findTool(name: string): Tool | undefined {
    return this.tools.find((tool) => tool.name === name);
  }

  private async runToolCall(name: string, args: string): Promise<string> {
    const tool = this.findTool(name);

    if (!tool) {
      return JSON.stringify({ error: `Unknown tool: ${name}` });
    }

    try {
      const result = await tool.execute(args ? JSON.parse(args) : {});
      return typeof result === "string" ? result : JSON.stringify(result);
    } catch (error) {
      return JSON.stringify({ error: (error as Error).message });
    }
  }

  async run(prompt: string): Promise<RunResult> {
    const messages: AgentMessage[] = [{ type: "user", text: prompt }];
    const tools = this.tools.map(toToolDefinition);

    for (let step = 1; step <= MAX_ITERATIONS; step++) {
      const result = await this.provider.generate({
        system: this.instructions,
        model: this.model,
        messages,
        tools,
      });

      if (result.toolCalls.length === 0) {
        return { finalOutput: result.text, steps: step };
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

        const output = await this.runToolCall(call.name, call.arguments);

        messages.push({
          type: "tool_result",
          id: call.id,
          name: call.name,
          output,
        });
      }
    }

    throw new Error(`Agent: exceeded ${MAX_ITERATIONS} iterations without a final response`);
  }
}
