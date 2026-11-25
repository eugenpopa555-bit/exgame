/** Coalesce module imports, but never cache a rejected import permanently. */
export function retryableLoader<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => {
    if (!pending) {
      pending = Promise.resolve().then(load).catch(error => {
        pending = undefined;
        throw error;
      });
    }
    return pending;
  };
}