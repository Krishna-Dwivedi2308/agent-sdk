import type { AgentInterceptor } from "./interceptor.ts";

export interface LoggingInterceptorOptions {
  log?: (message: string) => void;
}

export function loggingInterceptor(options: LoggingInterceptorOptions = {}): AgentInterceptor {
  const log = options.log ?? ((message: string) => console.log(message));

  return {
    onStep: ({ iteration, step, text, stepText, toolCalls, toolResults }) => {
      log(`[step ${iteration}] ${step ?? "UNKNOWN"}`);

      const detail = stepText ?? text;
      if (detail) {
        log(`  ${detail}`);
      }

      for (const call of toolCalls) {
        log(`  -> tool ${call.name}(${call.arguments})`);
      }

      for (const result of toolResults) {
        log(`  <- ${result.name}: ${result.output}`);
      }
    },
  };
}
