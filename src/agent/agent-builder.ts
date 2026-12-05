import { Agent } from "./agent.ts";

export class AgentBuilder {
  private name = "";
  private instructions = "";
  private model = "gpt-4o";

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
      model: this.model,
    });
  }
}
