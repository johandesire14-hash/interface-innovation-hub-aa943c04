import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import {
  consumeAppNavigationIntent,
  consumeOpenStudioIntent,
  consumePendingOpenStudioIntent,
  markAppNavigationIntent,
  markOpenStudioIntent,
} from "@/mansa/utils/navigationState";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("consumes the one-time openStudio navigation intent while preserving other state", () => {
    expect(consumeOpenStudioIntent({ openStudio: true, category: "membership" })).toEqual({
      openStudio: false,
      category: "membership",
    });
  });

  describe("product studio launch intent", () => {
    it("opens only after an explicit request and consumes it once", () => {
      expect(consumePendingOpenStudioIntent()).toBe(false);

      markOpenStudioIntent();

      expect(consumePendingOpenStudioIntent()).toBe(true);
      expect(consumePendingOpenStudioIntent()).toBe(false);
    });

    it("allows entry to /app only after an internal navigation request", () => {
      expect(consumeAppNavigationIntent()).toBe(false);

      markAppNavigationIntent();

      expect(consumeAppNavigationIntent()).toBe(true);
      expect(consumeAppNavigationIntent()).toBe(false);
    });
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each(["/login", "/app"])(
    "matches a page for %s instead of falling back to not found",
    (path) => {
      const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

      const matches = router.matchRoutes(path);

      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
    },
  );
});
