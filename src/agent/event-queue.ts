export class AsyncEventQueue<T> implements AsyncIterable<T> {
  private readonly values: T[] = [];
  private readonly waiters: Array<(result: IteratorResult<T>) => void> = [];
  private closed = false;

  push(value: T): void {
    if (this.closed) {
      return;
    }

    const waiter = this.waiters.shift();
    if (waiter) {
      waiter({ value, done: false });
      return;
    }

    this.values.push(value);
  }

  close(): void {
    if (this.closed) {
      return;
    }

    this.closed = true;

    for (const waiter of this.waiters) {
      waiter({ value: undefined, done: true });
    }

    this.waiters.length = 0;
  }

  [Symbol.asyncIterator](): AsyncGenerator<T> {
    return this.iterate();
  }

  private async *iterate(): AsyncGenerator<T> {
    try {
      while (true) {
        const value = this.values.shift();
        if (value !== undefined) {
          yield value;
          continue;
        }

        if (this.closed) {
          return;
        }

        const result = await new Promise<IteratorResult<T>>((resolve) => {
          this.waiters.push(resolve);
        });

        if (result.done) {
          return;
        }

        yield result.value;
      }
    } finally {
      this.close();
    }
  }
}
