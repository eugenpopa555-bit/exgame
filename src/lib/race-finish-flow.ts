/** Start confirmation in the same HUD callback as the finish, before the photo effect can run. */
export function createRaceFinishConfirmation<T>(confirm: () => Promise<T>) {
  let request: Promise<T> | null = null;
  return (phase: string) => {
    if (phase === 'won' && !request) request = confirm();
    return request;
  };
}