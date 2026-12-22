# thoughtloop

A provider-agnostic agent SDK for TypeScript. Define tools with Zod, build agents
with a fluent builder, stream every loop step, observe with interceptors, and
abort a run with an `AbortSignal`. Ships adapters for OpenAI, Anthropic, and
Gemini.

Requires Node 22.6+ and is ESM-only.

## Install

```bash
npm install thoughtloop
```

## Quick start

```ts
import { z } from "zod";
import { AgentBuilder, tool } from "thoughtloop";

const addNumbers = tool({
  name: "add_numbers",
  description: "Add two numbers and return their sum.",
  parameters: z.object({
    a: z.number(),
    b: z.number(),
  }),
  execute: ({ a, b }) => a + b,
});

const agent = new AgentBuilder()
  .setName("Calculator")
  .setInstructions("Use add_numbers for addition.")
  .addTool(addNumbers)
  .useDefaultProvider()
  .build();

const result = await agent.run("What is 17 + 25?");
console.log(result.finalOutput, result.steps);
```

`useDefaultProvider()` checks `OPENAI_API_KEY`, then `ANTHROPIC_API_KEY`, then
`GEMINI_API_KEY` / `GOOGLE_API_KEY`. You can also choose explicitly:

```ts
new AgentBuilder().setName("a").setInstructions("i").useOpenAI().build();
new AgentBuilder().setName("a").setInstructions("i").useAnthropic().build();
new AgentBuilder().setName("a").setInstructions("i").useGemini().build();
```

Use `.setModel("...")` to override a provider's default model.

## Custom providers

Implement the `Provider` interface and pass it with `.useProvider(...)` for a
custom backend. A provider translates the SDK request into a vendor call; the
exported `runAgentLoop` handles the pipeline, tool execution, interceptor
notifications, and abort checks:

```ts
import { runAgentLoop, type GenerateParams, type GenerateResult, type Provider } from "thoughtloop";

class MyProvider implements Provider {
  readonly name = "my-vendor";
  readonly defaultModel = "my-model";

  generate(params: GenerateParams) {
    return runAgentLoop(params, (stepParams) => this.generateStep(stepParams));
  }

  private async generateStep(params: GenerateParams): Promise<GenerateResult> {
    // Call the vendor with params.system, params.messages, params.tools,
    // and params.signal, then return { text, toolCalls }.
  }
}
```

`runAgentLoop` waits for an `OUTPUT` pipeline step, so it fits providers that use
the SDK's system prompt. A provider with its own native tool loop can implement
`generate` directly instead. See `examples/custom-provider.ts` for a runnable
version that needs no API key.

## Streaming

```ts
for await (const event of agent.stream("What is 17 + 25?")) {
  if (event.type === "step") {
    console.log(event.seq, event.event.step, event.event.stepText);
  }

  if (event.type === "done") {
    console.log(event.result.finalOutput, event.result.steps);
  }
}
```

Events are `step`, `done`, `error`, and `aborted`. Each carries `runId`, `seq`,
and `timestamp`; events are plain JSON and can be forwarded over SSE or a
WebSocket.

## Abort

```ts
const controller = new AbortController();

const result = await agent.run(prompt, { signal: controller.signal });
// or: for await (const event of agent.stream(prompt, { signal })) { ... }

controller.abort("User stopped the run");
```

`run()` rejects with `AgentAbortError`; `stream()` emits one `aborted` event and
closes. The signal is forwarded to the provider request and checked between loop
steps. Tools receive it as `execute(input, { signal })`.

Pass `runId` to `stream()` when a server needs to register the run before its
first event.

## Interceptors

```ts
import { loggingInterceptor } from "thoughtloop";

const agent = new AgentBuilder()
  .setName("Calculator")
  .setInstructions("Use add_numbers.")
  .addTool(addNumbers)
  .addInterceptor(loggingInterceptor())
  .addInterceptor({
    onStep: (event) => {
      console.log(event.iteration, event.step, event.toolCalls);
    },
  })
  .useOpenAI()
  .build();
```

`onStep` may return a promise; the loop waits for it before the next iteration.

## Examples

The repository includes runnable examples for tools, streaming, interceptors,
abort, custom providers, and a complete Express + React app that streams a live
run and cancels it mid-prompt:

```bash
node examples/basic.ts
cd examples/live-run && npm install && npm run dev
```

See `examples/README.md` for the full list.

## Development

```bash
npm install
npm run typecheck
npm run build
npm run lint
```

## License

MIT
