import { GeminiProvider } from "../providers/gemini.ts";
import { OpenAIProvider } from "../providers/openai.ts";
import type { Provider } from "../providers/provider.ts";
import type { Tool } from "../tools/tool.ts";
import { Agent } from "./agent.ts";

export type ProviderName = "openai" | "gemini";

export class AgentBuilder {
  private name = "";
  private instructions = "";
  private model?: string;
  private tools: Tool[] = [];
  private provider?: Provider;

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

  useProvider(provider: Provider): this {
    this.provider = provider;
    return this;
  }

  useOpenAI(options: { apiKey?: string } = {}): this {
    this.provider = new OpenAIProvider(options);
    return this;
  }

  useGemini(options: { apiKey?: string } = {}): this {
    this.provider = new GeminiProvider(options);
    return this;
  }

  useDefaultProvider(): this {
    const kind = detectProvider();
    return kind === "gemini" ? this.useGemini() : this.useOpenAI();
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
    });
  }
}

function detectProvider(): ProviderName {
  if (process.env.OPENAI_API_KEY) {
    return "openai";
  }
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) {
    return "gemini";
  }
  return "openai";
}

function createDefaultProvider(): Provider {
  return detectProvider() === "gemini" ? new GeminiProvider() : new OpenAIProvider();
}
