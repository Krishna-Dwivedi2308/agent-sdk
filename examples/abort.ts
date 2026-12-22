// Cancel a run while it is in flight.
//
// Run: node examples/abort.ts (no API key needed)
// The scripted provider waits 10 seconds; the controller aborts it after 1 second.
import {
  AgentAbortError,
  AgentBuilder,
  type GenerateParams,
  type GenerateResult,
  type Provider,
} from "../src/index.ts";

// A custom provider that simulates a slow model call. Unlike a real provider it
// does not call a vendor; it just waits and listens for the run's signal.
class SlowProvider implements Provider {
  readonly name = "slow";
  readonly defaultModel = "slow";

  async generate(params: GenerateParams): Promise<GenerateResult> {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 10_000);

      // The signal is the same one passed to run()/stream(). Clean up the timer
      // and reject so the SDK can normalize this into AgentAbortError.
      params.signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(new Error("The provider request was aborted."));
        },
        { once: true },
      );
    });

    return {
      text: JSON.stringify({ step: "OUTPUT", text: "Finished." }),
      toolCalls: [],
    };
  }
}

const agent = new AgentBuilder()
  .setName("Slow agent")
  .setInstructions("Wait for the provider to finish.")
  .useProvider(new SlowProvider())
  .build();

// One controller can start a run and stop it later from a button, timeout, or
// another API request.
const controller = new AbortController();
setTimeout(() => controller.abort("User stopped the run"), 1_000);

try {
  const result = await agent.run("Run the slow task.", { signal: controller.signal });
  console.log(result.finalOutput);
} catch (error) {
  // run() rejects with AgentAbortError; the message comes from abort(reason).
  if (error instanceof AgentAbortError) {
    console.log(`Aborted: ${error.message}`);
  } else {
    throw error;
  }
}
