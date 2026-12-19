export function retainAvailableConversationSelection<T extends { id: string }>(
  selectedId: string | null,
  conversations: readonly T[],
): string | null {
  if (!selectedId) return null;
  return conversations.some((conversation) => conversation.id === selectedId) ? selectedId : null;
}
