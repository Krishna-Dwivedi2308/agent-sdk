import { isAbortError, throwIfAborted } from "../agent/abort.ts";
import type { StepEvent, ToolResultEvent } from "../interceptors/interceptor.ts";
import type { ExecutableTool } from "../tools/tool.ts";
import type { GenerateParams, GenerateResult, ToolCall } from "./provider.ts";

const MAX_ITERATIONS = 20;

export type GenerateStep = (params: GenerateParams) => Promise<GenerateResult>;

interface PipelineStep {
  step?: string;
  text?: string;
  functionName?: string;
  input?: unknown;
}

function parsePipelineStep(text: string): PipelineStep | undefined {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;

  const tryParse = (value: string): PipelineStep | undefined => {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as PipelineStep;
      }
    } catch {
      return undefined;
    }
    return undefined;
  };

  const direct = tryParse(candidate);
  if (direct) {
    return direct;
  }

  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return tryParse(candidate.slice(start, end + 1));
  }

  return undefined;
}

function isOutputStep(step: PipelineStep | undefined): boolean {
  return step?.step?.toUpperCase() === "OUTPUT";
}

async function executeTool(
  tools: ExecutableTool[],
  call: ToolCall,
  signal?: AbortSignal,
): Promise<string> {
  throwIfAborted(signal);

  const tool = tools.find((candidate) => candidate.name === call.name);

  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${call.name}` });
  }

  try {
    const result = await tool.execute(call.arguments ? JSON.parse(call.arguments) : {}, { signal });
    throwIfAborted(signal);
    return typeof result === "string" ? result : JSON.stringify(result);
  } catch (error) {
    if (signal?.aborted) {
      throwIfAborted(signal);
    }
    if (isAbortError(error)) {
      throw error;
    }
    return JSON.stringify({ error: (error as Error).message });
  }
}

async function notifyInterceptors(
  interceptors: GenerateParams["interceptors"],
  event: StepEvent,
): Promise<void> {
  for (const interceptor of interceptors ?? []) {
    await interceptor.onStep?.(event);
  }
}

export async function runAgentLoop(
  params: GenerateParams,
  step: GenerateStep,
): Promise<GenerateResult> {
  const messages = [...params.messages];

  for (let iteration = 1; iteration <= MAX_ITERATIONS; iteration++) {
    throwIfAborted(params.signal);

    let result: GenerateResult;
    try {
      result = await step({ ...params, messages });
    } catch (error) {
      if (params.signal?.aborted) {
        throwIfAborted(params.signal);
      }
      throw error;
    }

    throwIfAborted(params.signal);

    if (result.text) {
      messages.push({ type: "assistant", text: result.text });
    }

    const toolResults: ToolResultEvent[] = [];

    for (const call of result.toolCalls) {
      throwIfAborted(params.signal);

      messages.push({
        type: "tool_call",
        id: call.id,
        name: call.name,
        arguments: call.arguments,
      });

      const output = await executeTool(params.tools, call, params.signal);

      messages.push({
        type: "tool_result",
        id: call.id,
        name: call.name,
        output,
      });

      toolResults.push({ id: call.id, name: call.name, output });
    }

    throwIfAborted(params.signal);

    const pipelineStep = parsePipelineStep(result.text);

    await notifyInterceptors(params.interceptors, {
      iteration,
      text: result.text,
      toolCalls: result.toolCalls,
      toolResults,
      ...(pipelineStep?.step ? { step: pipelineStep.step } : {}),
      ...(typeof pipelineStep?.text === "string" ? { stepText: pipelineStep.text } : {}),
    });

    throwIfAborted(params.signal);

    if (isOutputStep(pipelineStep)) {
      return {
        ...result,
        text: typeof pipelineStep?.text === "string" ? pipelineStep.text : result.text,
        steps: iteration,
      };
    }
  }

  throw new Error(`Provider: exceeded ${MAX_ITERATIONS} iterations without an OUTPUT step`);
}
