export class AgentAbortError extends Error {
  readonly name = "AbortError";

  constructor(message = "Agent run aborted") {
    super(message);
  }
}

export function abortMessage(reason: unknown): string {
  return reason instanceof Error
    ? reason.message
    : typeof reason === "string"
      ? reason
      : "Agent run aborted";
}

export function throwIfAborted(signal?: AbortSignal): void {
  if (!signal?.aborted) {
    return;
  }

  throw new AgentAbortError(abortMessage(signal.reason));
}

export function isAbortError(error: unknown): boolean {
  return (
    error instanceof AgentAbortError || (error instanceof Error && error.name === "AbortError")
  );
}
