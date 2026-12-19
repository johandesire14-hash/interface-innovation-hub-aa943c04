import { describe, expect, it } from "vitest";
import { retainAvailableConversationSelection } from "../mansa/utils/privateConversationSelection";

describe("retainAvailableConversationSelection", () => {
  const conversations = [{ id: "first" }, { id: "second" }];

  it("ne sélectionne pas automatiquement une conversation pour une liste peuplée", () => {
    expect(retainAvailableConversationSelection(null, conversations)).toBeNull();
  });

  it("conserve une sélection explicite encore disponible", () => {
    expect(retainAvailableConversationSelection("second", conversations)).toBe("second");
  });

  it("efface une sélection qui n’existe plus après le rafraîchissement", () => {
    expect(retainAvailableConversationSelection("removed", conversations)).toBeNull();
  });
});
