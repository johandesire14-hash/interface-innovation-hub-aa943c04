export function consumeOpenStudioIntent<T extends object>(
  state: T,
): T & { openStudio: false } {
  return { ...state, openStudio: false };
}
