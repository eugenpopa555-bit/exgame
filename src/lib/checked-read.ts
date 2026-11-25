/** A failed read is not a successful empty list or an absent record. */
export async function checkedRead<T>(request: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const result = await request;
  if (result.error) throw result.error;
  return result.data;
}

/** Commit display/read-receipt state only after the read is confirmed. */
export async function commitRead<T>(request: PromiseLike<{ data: T; error: unknown }>, commit: (data: T) => void): Promise<void> {
  commit(await checkedRead(request));
}