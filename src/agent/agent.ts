import type { AgentInterceptor, StepEvent } from "../interceptors/interceptor.ts";
import type { Provider } from "../providers/provider.ts";
import { type Tool, toExecutableTool } from "../tools/tool.ts";
import { abortMessage, isAbortError, throwIfAborted } from "./abort.ts";
import { AsyncEventQueue } from "./event-queue.ts";

export interface AgentConfig {
  name: string;
  instructions: string;
  model?: string;
  tools?: Tool[];
  provider: Provider;
  interceptors?: AgentInterceptor[];
}

export interface RunResult {
  finalOutput: string;
  steps: number;
}

export interface RunOptions {
  signal?: AbortSignal;
  runId?: string;
}

export interface AgentEventBase {
  runId: string;
  seq: number;
  timestamp: number;
}

export interface StepAgentEvent extends AgentEventBase {
  type: "step";
  event: StepEvent;
}

export interface DoneAgentEvent extends AgentEventBase {
  type: "done";
  result: RunResult;
}

export interface ErrorAgentEvent extends AgentEventBase {
  type: "error";
  message: string;
}

export interface AbortedAgentEvent extends AgentEventBase {
  type: "aborted";
  reason: string;
}

export type AgentEvent = StepAgentEvent | DoneAgentEvent | ErrorAgentEvent | AbortedAgentEvent;

function createRunId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const DEFAULT_SYSTEM_PROMPT = `
    You are an expert AI assistant.

    You have to analyse the user's input carefully and then you need to
    breakdown the problem into multiple sub problems before comming on to the final result.

    Always breakdown the users intention and how to solve that problem and then step by step solve it.

    We are going to follow a pipeline of "INITAL", "THINK", "TOOL_REQUEST", "ANALYSE" and "OUTPUT" pipline.

    The Pipeline:
    - "INITAL" When user gives an input, we will have an inital thought process on what this user is trying to do.
    - "THINK" this is where we are going to think about how to solve this and then start to breakdown the problem
    - "ANALYSE" this is where we will analyse the solution and also verify if the output is correct
    - "THINK" we can go back to think mode where we now see if any sub problem remanins and think
    - "ANALYSE" again analyse the problem and get onto a solution
    - "TOOL_REQUEST": use this for calling or requesting a tool. The format of output would be
        { "step": "TOOL_REQUEST", functionName: "getWeatherData", "input": "Goa" }
    - "OUTPUT" this is where we can end and give the final output to the user.

    Rules:
    - Always output one step at a time and wait for other step before proceeding.
    - Always maintain the sequence of pipeline as given in example
    - Always follow JSON output format strictly.

    Example:
  - "USER": What is 2 + 2 - 5 * 10 / 3?
    OUTPUT:
    - "INITAL": "The user wants me to solve a maths equation"
    - "THINK": "I will use the BODMAS formula and based on that I should firt multiple 5 * 10 which is 50"
    - "ANALYSE": "Yes, the bodmas is actaully right and now equation is 2 + 2 - 50 / 3"
    - "THINK": "Now as per rule I should perform divide which is dividing 50 / 3 which is 16.666667"
    - "ANALYSE": "Now the new equations remains 2 + 2 - 16.666667"
    - "THINK": "Now its simple we can just do 2 + 2 = 4 and new equation remains 4 - 16.6666667"
    - "ANALYSE": "Great, now lets just do the final step as simple subtraction"
    - "THINK": "After the final subtraction the ans remations -12.666667"
    - "OUTPUT": "The final output is "-12.666667"

    Example:
    - "USER" what is weather of Goa?
    OUTPUT:
   - "INITAL": "The user wants me to fetch weather information of Goa",
   - "THINK": "From the tools I can see we have a tool named getWeatherData which can be called"
   - "ANALYSE": "We are going right we can call getWeatherData with "GOA" as input"
   - "TOOL_REQUEST": { "functionName": "getWeatherData", "input": "goa" }
   - "TOOL_OUTPUT": The weather of Goa is sunny with some 30 degree c.
   - "THINK": "We got the weather info"
   - "OUTPUT": "The weather of Goa is sunny with some 30 degree c. Its goona be Hot"

   Output Format:
  { "step": "INITAL" | "THINK" | "TOOL_REQUEST |"ANALYSE" | "OUTPUT", "text": "<The Actual Text>", "functionName": "<NAME OF FUNCTION>", "input": "INPUT PARAMS of Function" }
`;

export class Agent {
  readonly name: string;
  readonly instructions: string;
  readonly model: string;
  readonly tools: Tool[];
  readonly provider: Provider;
  readonly interceptors: AgentInterceptor[];

  constructor(config: AgentConfig) {
    this.name = config.name;
    this.instructions = config.instructions;
    this.model = config.model ?? config.provider.defaultModel;
    this.tools = config.tools ?? [];
    this.provider = config.provider;
    this.interceptors = config.interceptors ?? [];
  }

  run(prompt: string, options: RunOptions = {}): Promise<RunResult> {
    return this.execute(prompt, this.interceptors, options.signal);
  }

  /**
   * Runs the agent and yields step, done, error, and aborted events as they happen.
   * Events are plain JSON, so they can be forwarded to a frontend over SSE
   * (`data: ${JSON.stringify(event)}\n\n`) or a WebSocket.
   */
  async *stream(prompt: string, options: RunOptions = {}): AsyncGenerator<AgentEvent> {
    const { signal } = options;
    const runId = options.runId ?? createRunId();
    const queue = new AsyncEventQueue<AgentEvent>();
    let seq = 0;

    const base = (): AgentEventBase => ({
      runId,
      seq: seq++,
      timestamp: Date.now(),
    });

    void this.execute(
      prompt,
      [
        ...this.interceptors,
        {
          onStep: (event) => {
            queue.push({ type: "step", ...base(), event });
          },
        },
      ],
      signal,
    )
      .then((result) => {
        queue.push({ type: "done", ...base(), result });
      })
      .catch((error: unknown) => {
        if (isAbortError(error) || signal?.aborted) {
          queue.push({ type: "aborted", ...base(), reason: abortMessage(error) });
          return;
        }
        queue.push({ type: "error", ...base(), message: (error as Error).message });
      })
      .finally(() => {
        queue.close();
      });

    for await (const event of queue) {
      yield event;
    }
  }

  private async execute(
    prompt: string,
    interceptors: AgentInterceptor[],
    signal?: AbortSignal,
  ): Promise<RunResult> {
    throwIfAborted(signal);

    const system = this.instructions
      ? `${DEFAULT_SYSTEM_PROMPT}\n\n${this.instructions}`
      : DEFAULT_SYSTEM_PROMPT;

    const result = await this.provider
      .generate({
        system,
        model: this.model,
        messages: [{ type: "user", text: prompt }],
        tools: this.tools.map(toExecutableTool),
        interceptors,
        ...(signal ? { signal } : {}),
      })
      .catch((error: unknown) => {
        if (signal?.aborted) {
          throwIfAborted(signal);
        }
        throw error;
      });

    throwIfAborted(signal);

    return { finalOutput: result.text, steps: result.steps ?? 1 };
  }
}
