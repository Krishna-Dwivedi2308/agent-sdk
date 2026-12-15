import type { Provider } from "../providers/provider.ts";
import { type Tool, toExecutableTool } from "../tools/tool.ts";

export interface AgentConfig {
  name: string;
  instructions: string;
  model?: string;
  tools?: Tool[];
  provider: Provider;
}

export interface RunResult {
  finalOutput: string;
  steps: number;
}

const DEFAULT_SYSTEM_PROMPT = [
  "You are an autonomous agent running in a tool-calling loop.",
  "Use the available tools when they help answer the request.",
  "After each tool result, decide whether to call more tools or finish.",
  "Only give your final answer once the request is fully resolved.",
].join(" ");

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

  async run(prompt: string): Promise<RunResult> {
    const system = this.instructions
      ? `${DEFAULT_SYSTEM_PROMPT}\n\n${this.instructions}`
      : DEFAULT_SYSTEM_PROMPT;

    const result = await this.provider.generate({
      system,
      model: this.model,
      messages: [{ type: "user", text: prompt }],
      tools: this.tools.map(toExecutableTool),
    });

    return { finalOutput: result.text, steps: result.steps ?? 1 };
  }
}
