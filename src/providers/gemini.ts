import { type Content, type FunctionDeclaration, GoogleGenAI } from "@google/genai";
import { runAgentLoop } from "./loop.ts";
import type { AgentMessage, GenerateParams, GenerateResult, Provider } from "./provider.ts";

export interface GeminiProviderOptions {
  apiKey?: string;
}

export class GeminiProvider implements Provider {
  readonly name = "gemini";
  readonly defaultModel = "gemini-2.5-flash";

  private client?: GoogleGenAI;
  private readonly apiKey: string | undefined;

  constructor(options: GeminiProviderOptions = {}) {
    this.apiKey = options.apiKey;
  }

  private async getClient(): Promise<GoogleGenAI> {
    if (this.client) {
      return this.client;
    }

    this.client = this.apiKey ? new GoogleGenAI({ apiKey: this.apiKey }) : new GoogleGenAI();
    return this.client;
  }

  private toContents(messages: AgentMessage[]): Content[] {
    return messages.flatMap((message): Content[] => {
      switch (message.type) {
        case "user":
          return [{ role: "user", parts: [{ text: message.text }] }];
        case "assistant":
          return message.text ? [{ role: "model", parts: [{ text: message.text }] }] : [];
        case "tool_call":
          return [
            {
              role: "model",
              parts: [
                {
                  functionCall: {
                    id: message.id,
                    name: message.name,
                    args: JSON.parse(message.arguments || "{}"),
                  },
                },
              ],
            },
          ];
        case "tool_result":
          return [
            {
              role: "user",
              parts: [
                {
                  functionResponse: {
                    id: message.id,
                    name: message.name,
                    response: { output: message.output },
                  },
                },
              ],
            },
          ];
        default: {
          const exhaustive: never = message;
          throw new Error(`Unhandled message type: ${JSON.stringify(exhaustive)}`);
        }
      }
    });
  }

  private toTools(
    tools: GenerateParams["tools"],
  ): Array<{ functionDeclarations: FunctionDeclaration[] }> {
    return [
      {
        functionDeclarations: tools.map(
          (tool): FunctionDeclaration => ({
            name: tool.name,
            description: tool.description,
            parametersJsonSchema: tool.parameters,
          }),
        ),
      },
    ];
  }

  async generate(params: GenerateParams): Promise<GenerateResult> {
    return runAgentLoop(params, (stepParams) => this.generateStep(stepParams));
  }

  private async generateStep(params: GenerateParams): Promise<GenerateResult> {
    const client = await this.getClient();

    const response = await client.models.generateContent({
      model: params.model,
      contents: this.toContents(params.messages),
      config: {
        systemInstruction: params.system,
        tools: this.toTools(params.tools),
        ...(params.signal ? { abortSignal: params.signal } : {}),
      },
    });

    const toolCalls = (response.functionCalls ?? []).map((call, index) => ({
      id: call.id ?? `${call.name ?? "call"}-${index}`,
      name: call.name ?? "",
      arguments: JSON.stringify(call.args ?? {}),
    }));

    return { text: response.text ?? "", toolCalls };
  }
}
