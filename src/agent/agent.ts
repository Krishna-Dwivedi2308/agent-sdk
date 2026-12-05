import OpenAI from "openai";

const client = new OpenAI();

export interface AgentOptions {
  name: string;
  instructions: string;
}

export class Agent {
  readonly name: string;
  readonly instructions: string;

  constructor({ name, instructions }: AgentOptions) {
    this.name = name;
    this.instructions = instructions;
  }
}

export async function run(agent: Agent, prompt: string) {
  const response = await client.responses.create({
    model: "gpt-4o",
    instructions: agent.instructions,
    input: prompt,
  });

  return { finalOutput: response.output_text };
}
