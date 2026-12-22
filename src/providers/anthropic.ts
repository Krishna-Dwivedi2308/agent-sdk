import Anthropic from "@anthropic-ai/sdk";
import type {
  Tool as AnthropicTool,
  ContentBlockParam,
  MessageParam,
} from "@anthropic-ai/sdk/resources/messages/messages";
import { runAgentLoop } from "./loop.ts";
import type { AgentMessage, GenerateParams, GenerateResult, Provider } from "./provider.ts";

export interface AnthropicProviderOptions {
  apiKey?: string;
}

export class AnthropicProvider implements Provider {
  readonly name = "anthropic";
  readonly defaultModel = "claude-sonnet-5-5";

  private client?: Anthropic;
  private readonly apiKey: string | undefined;

  constructor(options: AnthropicProviderOptions = {}) {
    this.apiKey = options.apiKey;
  }

  private getClient(): Anthropic {
    this.client ??= this.apiKey ? new Anthropic({ apiKey: this.apiKey }) : new Anthropic();
    return this.client;
  }

  private toMessage(message: AgentMessage): {
    role: "user" | "assistant";
    content: ContentBlockParam[];
  } {
    switch (message.type) {
      case "user":
        return { role: "user", content: [{ type: "text", text: message.text }] };
      case "assistant":
        return { role: "assistant", content: [{ type: "text", text: message.text }] };
      case "tool_call":
        return {
          role: "assistant",
          content: [
            {
              type: "tool_use",
              id: message.id,
              name: message.name,
              input: JSON.parse(message.arguments || "{}"),
            },
          ],
        };
      case "tool_result":
        return {
          role: "user",
          content: [
            {
              type: "tool_result",
              tool_use_id: message.id,
              content: message.output,
            },
          ],
        };
      default: {
        const exhaustive: never = message;
        throw new Error(`Unhandled message type: ${JSON.stringify(exhaustive)}`);
      }
    }
  }

  private toMessages(messages: AgentMessage[]): MessageParam[] {
    const merged: Array<{ role: "user" | "assistant"; content: ContentBlockParam[] }> = [];

    for (const message of messages) {
      const converted = this.toMessage(message);
      const previous = merged.at(-1);

      if (previous && previous.role === converted.role) {
        previous.content.push(...converted.content);
      } else {
        merged.push(converted);
      }
    }

    return merged;
  }

  private toTools(tools: GenerateParams["tools"]): AnthropicTool[] {
    return tools.map(
      (tool): AnthropicTool => ({
        name: tool.name,
        description: tool.description,
        input_schema: {
          type: "object",
          ...tool.parameters,
        } as AnthropicTool.InputSchema,
      }),
    );
  }

  async generate(params: GenerateParams): Promise<GenerateResult> {
    return runAgentLoop(params, (stepParams) => this.generateStep(stepParams));
  }

  private async generateStep(params: GenerateParams): Promise<GenerateResult> {
    const response = await this.getClient().messages.create(
      {
        model: params.model,
        max_tokens: 4096,
        system: params.system,
        messages: this.toMessages(params.messages),
        tools: this.toTools(params.tools),
      },
      params.signal ? { signal: params.signal } : undefined,
    );

    const text = response.content
      .filter((block) => block.type === "text")
      .map((block) => block.text)
      .join("");

    const toolCalls = response.content
      .filter((block) => block.type === "tool_use")
      .map((block) => ({
        id: block.id,
        name: block.name,
        arguments: JSON.stringify(block.input ?? {}),
      }));

    return { text, toolCalls };
  }
}
