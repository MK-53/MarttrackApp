/**
 * Unit test: exponential backoff scheduling in MartTrackContext polling
 *
 * Validates: Requirements 2.5 — polling backoff must be monotonically
 * non-decreasing up to the 60 000 ms cap.
 *
 * This test is written against the INTENDED implementation (task 6.2).
 * It will NOT pass against the current setInterval-based code — that is expected.
 * Task 6.5 asserts it passes after task 6.2 is complete.
 */

import React from "react";
import { act, render } from "@testing-library/react-native";
import { MartTrackProvider } from "./MartTrackContext";

// ---------------------------------------------------------------------------
// Mock the external services that MartTrackProvider depends on
// ---------------------------------------------------------------------------

jest.mock("../services/storage", () => ({
  loadDataForStore: jest.fn(() =>
    Promise.resolve({
      schemaVersion: 1,
      items: [],
      batches: [],
      sales: [],
      editHistory: [],
      counters: { itemId: 1, batchId: 1, saleId: 1, editId: 1 },
      settings: { theme: "dark" },
    }),
  ),
  saveDataForStore: jest.fn(() => Promise.resolve()),
}));

jest.mock("../services/stores", () => ({
  ensureStoreRegistry: jest.fn(() =>
    Promise.resolve({
      stores: [
        {
          id: "remote-store-1",
          name: "PC Shop",
          role: "owner",
          location: "pc",
          serverUrl: "http://192.168.1.10:8080",
        },
      ],
      activeStoreId: "remote-store-1",
    }),
  ),
  getStoreAccessToken: jest.fn(() => Promise.resolve("test-access-token")),
  setActiveStoreId: jest.fn(),
  getStoreList: jest.fn(() => Promise.resolve([])),
}));

// fetchStoreSnapshot always rejects — simulates an unreachable server
jest.mock("../services/storeClient", () => ({
  fetchStoreSnapshot: jest.fn(() => Promise.reject(new Error("Network unreachable"))),
  sendStoreAction: jest.fn(),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "00000000-0000-0000-0000-000000000000"),
}));

// ---------------------------------------------------------------------------
// Test
// ---------------------------------------------------------------------------

describe("MartTrackContext polling backoff", () => {
  let setTimeoutSpy;
  let originalRandom;

  beforeEach(() => {
    // Fix Math.random to 0.5 so jitter factor = 0.8 + 0.5 * 0.4 = 1.0 (no change)
    originalRandom = Math.random;
    Math.random = () => 0.5;

    jest.useFakeTimers();

    // Spy on setTimeout AFTER enabling fake timers so we capture the fake version
    setTimeoutSpy = jest.spyOn(global, "setTimeout");
  });

  afterEach(() => {
    Math.random = originalRandom;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test(
    "each successive retry delay is >= the previous delay (pre-jitter) and capped at 60 000 ms after 5 consecutive poll failures",
    async () => {
      // Render synchronously (do not wrap render itself in async act — that
      // causes RNTL to access the renderer root after it has already unmounted).
      const container = render(<MartTrackProvider><></></MartTrackProvider>);

      // Let all pending microtasks (the async init effects: registry + snapshot
      // load) settle before we start measuring scheduling calls.
      await act(async () => {
        jest.runAllTicks();
        jest.runAllTimers();
      });

      // Clear setTimeout spy so we only capture calls from the polling loop.
      setTimeoutSpy.mockClear();

      // Run 5 poll cycles.  Each cycle:
      //   1. The pending setTimeout fires, running the poll function.
      //   2. fetchStoreSnapshot rejects (server unreachable).
      //   3. Backoff doubles and a new setTimeout is scheduled for the next retry.
      const collectedDelays = [];

      for (let i = 0; i < 5; i++) {
        // Fire the currently-pending timer (runs the poll, which will reject)
        await act(async () => {
          jest.runOnlyPendingTimers();
        });

        // After the failed poll, the implementation should have scheduled the
        // next retry via setTimeout(fn, delay).  Capture that delay value.
        const schedulingCalls = setTimeoutSpy.mock.calls.filter(
          ([, delay]) => typeof delay === "number" && delay > 0,
        );

        if (schedulingCalls.length > 0) {
          // The most recent scheduling call is for the next retry.
          const latestDelay = schedulingCalls[schedulingCalls.length - 1][1];
          collectedDelays.push(latestDelay);
        }
      }

      container.unmount();

      // We must have collected at least 5 delay values (one per failure).
      expect(collectedDelays.length).toBeGreaterThanOrEqual(5);

      // With Math.random() === 0.5 the jitter factor is exactly 1.0, so
      // collectedDelays[i] equals the raw pre-jitter backoff value.

      // Expected sequence: 3000 → 6000 → 12000 → 24000 → 48000
      const firstFive = collectedDelays.slice(0, 5);

      // 1. Each delay must be >= its predecessor (monotonically non-decreasing).
      for (let i = 1; i < firstFive.length; i++) {
        expect(firstFive[i]).toBeGreaterThanOrEqual(firstFive[i - 1]);
      }

      // 2. No delay may exceed the 60 000 ms cap.
      for (const delay of firstFive) {
        expect(delay).toBeLessThanOrEqual(60_000);
      }

      // 3. With Math.random fixed at 0.5, delays should follow the exact
      //    doubling sequence starting from 3 000 ms.
      const expectedSequence = [3_000, 6_000, 12_000, 24_000, 48_000];
      expect(firstFive).toEqual(expectedSequence);
    },
  );
});
