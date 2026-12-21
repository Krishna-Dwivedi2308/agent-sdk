import type { ToolCall } from "../providers/provider.ts";

export interface ToolResultEvent {
  id: string;
  name: string;
  output: string;
}

export interface StepEvent {
  iteration: number;
  step?: string;
  text: string;
  stepText?: string;
  toolCalls: ToolCall[];
  toolResults: ToolResultEvent[];
}

export interface AgentInterceptor {
  onStep?(event: StepEvent): void | Promise<void>;
}
