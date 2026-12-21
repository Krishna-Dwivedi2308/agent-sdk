import type { AgentInterceptor } from "../interceptors/interceptor.ts";
import { AnthropicProvider } from "../providers/anthropic.ts";
import { GeminiProvider } from "../providers/gemini.ts";
import { OpenAIProvider } from "../providers/openai.ts";
import type { Provider } from "../providers/provider.ts";
import type { Tool } from "../tools/tool.ts";
import { Agent } from "./agent.ts";

export type ProviderName = "openai" | "anthropic" | "gemini";

export class AgentBuilder {
  private name = "";
  private instructions = "";
  private model?: string;
  private tools: Tool[] = [];
  private provider?: Provider;
  private interceptors: AgentInterceptor[] = [];

  setName(name: string): this {
    this.name = name;
    return this;
  }

  setInstructions(instructions: string): this {
    this.instructions = instructions;
    return this;
  }

  setModel(model: string): this {
    this.model = model;
    return this;
  }

  addTool(tool: Tool): this {
    this.tools.push(tool);
    return this;
  }

  addInterceptor(interceptor: AgentInterceptor): this {
    this.interceptors.push(interceptor);
    return this;
  }

  useProvider(provider: Provider): this {
    this.provider = provider;
    return this;
  }

  useOpenAI(options: { apiKey?: string } = {}): this {
    this.provider = new OpenAIProvider(options);
    return this;
  }

  useAnthropic(options: { apiKey?: string } = {}): this {
    this.provider = new AnthropicProvider(options);
    return this;
  }

  useGemini(options: { apiKey?: string } = {}): this {
    this.provider = new GeminiProvider(options);
    return this;
  }

  useDefaultProvider(): this {
    switch (detectProvider()) {
      case "anthropic":
        return this.useAnthropic();
      case "gemini":
        return this.useGemini();
      default:
        return this.useOpenAI();
    }
  }

  build(): Agent {
    if (!this.name) {
      throw new Error("AgentBuilder: name is required");
    }
    if (!this.instructions) {
      throw new Error("AgentBuilder: instructions are required");
    }

    return new Agent({
      name: this.name,
      instructions: this.instructions,
      ...(this.model ? { model: this.model } : {}),
      tools: this.tools,
      provider: this.provider ?? createDefaultProvider(),
      interceptors: this.interceptors,
    });
  }
}

function detectProvider(): ProviderName {
  if (process.env.OPENAI_API_KEY) {
    return "openai";
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return "anthropic";
  }
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
    return "gemini";
  }
  return "openai";
}

function createDefaultProvider(): Provider {
  switch (detectProvider()) {
    case "anthropic":
      return new AnthropicProvider();
    case "gemini":
      return new GeminiProvider();
    default:
      return new OpenAIProvider();
  }
}
