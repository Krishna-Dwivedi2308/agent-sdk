import { z } from "zod";

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolContext {
  signal?: AbortSignal | undefined;
}

export interface ExecutableTool extends ToolDefinition {
  execute: (input: unknown, context?: ToolContext) => unknown | Promise<unknown>;
}

export interface Tool {
  name: string;
  description: string;
  parameters: z.ZodType;
  execute: (input: unknown, context?: ToolContext) => unknown | Promise<unknown>;
}

export interface ToolConfig<TInput> {
  name: string;
  description: string;
  parameters: z.ZodType<TInput>;
  execute: (input: TInput, context?: ToolContext) => unknown | Promise<unknown>;
}

export function tool<TInput>(config: ToolConfig<TInput>): Tool {
  return {
    name: config.name,
    description: config.description,
    parameters: config.parameters,
    execute: (input, context) => config.execute(config.parameters.parse(input), context),
  };
}

export function toExecutableTool(tool: Tool): ExecutableTool {
  const parameters = z.toJSONSchema(tool.parameters, {
    target: "draft-7",
    io: "input",
  }) as Record<string, unknown>;

  const { $schema, ...rest } = parameters;

  return {
    name: tool.name,
    description: tool.description,
    parameters: rest,
    execute: tool.execute,
  };
}
