import OpenAI from "openai";
import type {
  Tool as OpenAITool,
  Response,
  ResponseFunctionToolCall,
  ResponseInputItem,
} from "openai/resources/responses/responses";
import { runAgentLoop } from "./loop.ts";
import type { AgentMessage, GenerateParams, GenerateResult, Provider } from "./provider.ts";

export interface OpenAIProviderOptions {
  apiKey?: string;
}

export class OpenAIProvider implements Provider {
  readonly name = "openai";
  readonly defaultModel = "gpt-4o";

  private client?: OpenAI;
  private readonly apiKey: string | undefined;

  constructor(options: OpenAIProviderOptions = {}) {
    this.apiKey = options.apiKey;
  }

  private getClient(): OpenAI {
    this.client ??= this.apiKey ? new OpenAI({ apiKey: this.apiKey }) : new OpenAI();
    return this.client;
  }

  private toInput(messages: AgentMessage[]): ResponseInputItem[] {
    return messages.map((message): ResponseInputItem => {
      switch (message.type) {
        case "user":
          return { role: "user", content: message.text };
        case "assistant":
          return { role: "assistant", content: message.text };
        case "tool_call":
          return {
            type: "function_call",
            call_id: message.id,
            name: message.name,
            arguments: message.arguments,
          };
        case "tool_result":
          return {
            type: "function_call_output",
            call_id: message.id,
            output: message.output,
          };
        default: {
          const exhaustive: never = message;
          throw new Error(`Unhandled message type: ${JSON.stringify(exhaustive)}`);
        }
      }
    });
  }

  private toTools(tools: GenerateParams["tools"]): OpenAITool[] {
    return tools.map(
      (tool) =>
        ({
          type: "function",
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
          strict: false,
        }) as OpenAITool,
    );
  }

  async generate(params: GenerateParams): Promise<GenerateResult> {
    return runAgentLoop(params, (stepParams) => this.generateStep(stepParams));
  }

  private async generateStep(params: GenerateParams): Promise<GenerateResult> {
    const response: Response = await this.getClient().responses.create(
      {
        model: params.model,
        instructions: params.system,
        input: this.toInput(params.messages),
        tools: this.toTools(params.tools),
      },
      params.signal ? { signal: params.signal } : undefined,
    );

    const toolCalls = response.output
      .filter((item): item is ResponseFunctionToolCall => item.type === "function_call")
      .map((call) => ({
        id: call.call_id,
        name: call.name,
        arguments: call.arguments,
      }));

    return { text: response.output_text, toolCalls };
  }
}
