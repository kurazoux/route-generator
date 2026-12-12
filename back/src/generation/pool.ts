/**
 * Map over items with bounded concurrency, preserving input order.
 *
 * A rejected worker does not cancel the others: the pipeline needs every plan
 * outcome, and failures are already handled inside the worker.
 */
export async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<readonly R[]> {
  const results: R[] = [];
  let nextIndex = 0;

  const run = async (): Promise<void> => {
    for (;;) {
      const index = nextIndex;
      nextIndex += 1;

      if (index >= items.length) {
        return;
      }

      const item = items[index];
      if (item === undefined) {
        continue;
      }

      results[index] = await worker(item);
    }
  };

  const runners = Array.from(
    { length: Math.min(Math.max(1, concurrency), items.length) },
    () => run(),
  );

  await Promise.all(runners);

  return results;
}
