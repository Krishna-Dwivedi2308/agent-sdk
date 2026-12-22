import type { AgentInterceptor } from "../interceptors/interceptor.ts";
import type { ExecutableTool } from "../tools/tool.ts";

export interface ToolCall {
  id: string;
  name: string;
  arguments: string;
}

export type AgentMessage =
  | { type: "user"; text: string }
  | { type: "assistant"; text: string }
  | { type: "tool_call"; id: string; name: string; arguments: string }
  | { type: "tool_result"; id: string; name: string; output: string };

export interface GenerateParams {
  system: string;
  model: string;
  messages: AgentMessage[];
  tools: ExecutableTool[];
  interceptors?: AgentInterceptor[];
  signal?: AbortSignal;
}

export interface GenerateResult {
  text: string;
  toolCalls: ToolCall[];
  steps?: number;
}

export interface Provider {
  readonly name: string;
  readonly defaultModel: string;
  generate(params: GenerateParams): Promise<GenerateResult>;
}
