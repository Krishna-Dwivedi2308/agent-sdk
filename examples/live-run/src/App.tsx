import { useEffect, useRef, useState } from "react";

interface ToolCall {
  id?: string;
  name: string;
  arguments: string;
}

interface ToolResult {
  id?: string;
  name: string;
  output: string;
}

type StreamEvent =
  | { type: "start"; runId: string }
  | {
      type: "step";
      runId: string;
      seq: number;
      timestamp: number;
      event: {
        iteration: number;
        step?: string;
        text: string;
        stepText?: string;
        toolCalls?: ToolCall[];
        toolResults?: ToolResult[];
      };
    }
  | {
      type: "done";
      runId: string;
      seq: number;
      timestamp: number;
      result: { finalOutput: string; steps: number };
    }
  | {
      type: "error";
      runId?: string;
      seq?: number;
      timestamp?: number;
      message: string;
    }
  | {
      type: "aborted";
      runId: string;
      seq: number;
      timestamp: number;
      reason: string;
    };

type Status = "idle" | "streaming" | "stopping" | "done" | "aborted" | "error";

interface LogEntry {
  id: number;
  event: StreamEvent;
}

const STATUS_LABELS: Record<Status, string> = {
  idle: "Ready",
  streaming: "Streaming",
  stopping: "Stopping",
  done: "Done",
  aborted: "Aborted",
  error: "Error",
};

function EventRow({ event }: { event: StreamEvent }) {
  switch (event.type) {
    case "start":
      return (
        <div className="event event--meta">
          <span className="tag">start</span>
          <span className="muted">run {event.runId}</span>
        </div>
      );

    case "step": {
      const phase = event.event.step ?? "TOOL";
      const text = event.event.stepText ?? event.event.text;

      return (
        <div className="event">
          <div className="event__head">
            <span className="tag tag--step">#{event.seq}</span>
            <span className="event__phase">{phase}</span>
          </div>
          {text ? <p className="event__text">{text}</p> : null}
          {(event.event.toolCalls ?? []).map((call) => (
            <p className="event__tool" key={call.id ?? `${call.name}-${call.arguments}`}>
              <span className="event__arrow">→</span> {call.name}({call.arguments})
            </p>
          ))}
          {(event.event.toolResults ?? []).map((result) => (
            <p
              className="event__tool event__tool--result"
              key={result.id ?? `${result.name}-${result.output}`}
            >
              <span className="event__arrow">←</span> {result.name}: {result.output}
            </p>
          ))}
        </div>
      );
    }

    case "done":
      return (
        <div className="event event--done">
          <span className="tag tag--done">done</span>
          <p className="event__text">{event.result.finalOutput}</p>
          <span className="muted">{event.result.steps} step(s)</span>
        </div>
      );

    case "aborted":
      return (
        <div className="event event--aborted">
          <span className="tag tag--aborted">aborted</span>
          <p className="event__text">{event.reason}</p>
        </div>
      );

    case "error":
      return (
        <div className="event event--error">
          <span className="tag tag--error">error</span>
          <p className="event__text">{event.message}</p>
        </div>
      );
  }
}

export default function App() {
  const [prompt, setPrompt] = useState("What is 17 + 25?");
  const [events, setEvents] = useState<LogEntry[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const sourceRef = useRef<EventSource | null>(null);
  const runIdRef = useRef<string | undefined>(undefined);
  const logRef = useRef<HTMLDivElement | null>(null);
  const nextEventId = useRef(0);

  const running = status === "streaming" || status === "stopping";

  useEffect(() => {
    return () => {
      sourceRef.current?.close();
    };
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when a new event arrives
  useEffect(() => {
    const log = logRef.current;
    if (log) {
      log.scrollTop = log.scrollHeight;
    }
  }, [events]);

  const start = () => {
    sourceRef.current?.close();
    runIdRef.current = undefined;
    setEvents([]);
    setError(null);
    setStatus("streaming");

    const source = new EventSource(`/api/agent?q=${encodeURIComponent(prompt)}`);
    sourceRef.current = source;

    source.addEventListener("agent", (message) => {
      const event = JSON.parse((message as MessageEvent).data) as StreamEvent;
      const entry: LogEntry = { id: nextEventId.current++, event };
      setEvents((current) => [...current, entry]);

      if (event.type === "start") {
        runIdRef.current = event.runId;
        return;
      }

      if (event.type === "done") {
        setStatus("done");
        source.close();
        return;
      }

      if (event.type === "aborted") {
        setStatus("aborted");
        source.close();
        return;
      }

      if (event.type === "error") {
        setStatus("error");
        setError(event.message);
        source.close();
      }
    });

    source.onerror = () => {
      if (source.readyState === EventSource.CLOSED) {
        return;
      }

      setStatus((current) => (current === "streaming" ? "error" : current));
      setError((current) => current ?? "The event stream closed unexpectedly.");
      source.close();
    };
  };

  const cancel = async () => {
    const runId = runIdRef.current;
    if (!runId) {
      return;
    }

    setStatus("stopping");

    try {
      const response = await fetch(`/api/agent/${encodeURIComponent(runId)}/stop`, {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`Stop failed (${response.status})`);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Stop failed";
      setStatus("error");
      setError(message);
    }
  };

  return (
    <main className="page">
      <header className="masthead">
        <div className="brand">
          <span className="mark" aria-hidden="true">
            A
          </span>
          <div>
            <h1>
              agent-sdk <span>live run</span>
            </h1>
            <p>Start a run, watch the streamed steps, cancel it mid-run.</p>
          </div>
        </div>
        <span className={`status status--${status}`}>{STATUS_LABELS[status]}</span>
      </header>

      <section className="controls">
        <label className="field">
          <span className="field__label">Prompt</span>
          <input
            className="field__input"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !running && prompt.trim()) {
                start();
              }
            }}
            placeholder="Ask the agent something…"
            disabled={running}
          />
        </label>

        <div className="actions">
          <button
            className="btn btn--primary"
            type="button"
            onClick={start}
            disabled={running || !prompt.trim()}
          >
            Start agent
          </button>
          <button
            className="btn btn--secondary"
            type="button"
            onClick={cancel}
            disabled={status !== "streaming"}
          >
            Cancel run
          </button>
        </div>
      </section>

      {error ? (
        <p className="banner" role="alert">
          {error}
        </p>
      ) : null}

      <section className="log-card">
        <div className="log-card__head">
          <span className="log-card__title">Streamed events</span>
          <span className="log-card__meta">{events.length} event(s)</span>
        </div>
        <div className="log" ref={logRef} aria-live="polite">
          {events.length === 0 ? (
            <p className="log__empty">Start a run to see step, tool, and output events here.</p>
          ) : null}
          {events.map((entry) => (
            <EventRow key={entry.id} event={entry.event} />
          ))}
        </div>
      </section>
    </main>
  );
}
