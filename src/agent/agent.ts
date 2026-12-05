import OpenAI from "openai";

export interface AgentConfig {
  name: string;
  instructions: string;
  model: string;
}

export class Agent {
  readonly name: string;
  readonly instructions: string;
  readonly model: string;

  private client?: OpenAI;

  constructor(config: AgentConfig) {
    this.name = config.name;
    this.instructions = config.instructions;
    this.model = config.model;
  }

  private getClient(): OpenAI {
    this.client ??= new OpenAI();
    return this.client;
  }

  async run(prompt: string) {
    const response = await this.getClient().responses.create({
      model: this.model,
      instructions: this.instructions,
      input: prompt,
    });

    return { finalOutput: response.output_text };
  }
}
