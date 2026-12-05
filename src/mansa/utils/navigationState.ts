export function consumeOpenStudioIntent<T extends object>(state: T): T & { openStudio: false } {
  return { ...state, openStudio: false };
}

let pendingOpenStudioIntent = false;
let pendingAppNavigationIntent = false;

export function markAppNavigationIntent(): void {
  pendingAppNavigationIntent = true;
}

export function consumeAppNavigationIntent(): boolean {
  const wasPending = pendingAppNavigationIntent;
  pendingAppNavigationIntent = false;
  return wasPending;
}

export function markOpenStudioIntent(): void {
  pendingOpenStudioIntent = true;
}

export function consumePendingOpenStudioIntent(): boolean {
  const wasPending = pendingOpenStudioIntent;
  pendingOpenStudioIntent = false;
  return wasPending;
}
