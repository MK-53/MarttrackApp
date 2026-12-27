/**
 * Unit test for LoginScreen PIN brute-force lockout — Requirement 2.9
 *
 * After 6 consecutive wrong-PIN attempts the screen must lock the user out.
 * On the 7th attempt:
 *   - `verifyPin` must NOT be called (lockout gate fires before it).
 *   - The displayed error text must contain "locked" or a remaining-seconds
 *     countdown (e.g. "30 seconds").
 *
 * NOTE: This test is expected to FAIL until tasks 10.2–10.5 add the
 * `attemptCount` / `lockedUntil` refs and the guard block to `LoginScreen.jsx`.
 *
 * Validates: Requirements 2.9
 */

import React from "react";
import { fireEvent, render, screen, act, waitFor } from "@testing-library/react-native";
import { DARK_COLORS } from "../constants/colors";
import { MartTrackContext } from "../state/MartTrackContext";
import LoginScreen from "./LoginScreen";

// ---------------------------------------------------------------------------
// Mock the auth service so we control verifyPin's return value and can spy on
// how many times it is called.
// ---------------------------------------------------------------------------

const mockVerifyPin = jest.fn().mockResolvedValue(false); // always wrong
const mockHasPin   = jest.fn().mockResolvedValue(true);  // PIN already set → "enter" mode

jest.mock("../services/auth", () => ({
  hasPin:    () => mockHasPin(),
  createPin: jest.fn().mockResolvedValue(undefined),
  verifyPin: (...args) => mockVerifyPin(...args),
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function renderLoginScreen(onLogin = jest.fn()) {
  return render(
    <MartTrackContext.Provider
      value={{
        theme: "dark",
        colors: DARK_COLORS,
      }}
    >
      <LoginScreen onLogin={onLogin} />
    </MartTrackContext.Provider>,
  );
}

/**
 * Wait for the screen to transition out of "loading" (hasPin resolves) and
 * into "enter" mode so the PIN input and Unlock button are visible.
 */
async function waitForEnterMode() {
  await waitFor(() => screen.getByText("Unlock"), { timeout: 5000 });
}

/**
 * Enter a PIN value and press Unlock, waiting for the async handler to settle.
 */
async function submitPin(pin) {
  const input = screen.getByPlaceholderText("Enter PIN");
  fireEvent.changeText(input, pin);
  await act(async () => {
    fireEvent.press(screen.getByText("Unlock"));
    await new Promise(resolve => setTimeout(resolve, 0));
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
  mockVerifyPin.mockResolvedValue(false);
  mockHasPin.mockResolvedValue(true);
});

test(
  "verifyPin is not called on the 7th attempt and error contains lockout message",
  async () => {
    renderLoginScreen();
    await waitForEnterMode();

    // Attempts 1–6: each should call verifyPin and fail.
    for (let i = 1; i <= 6; i++) {
      await submitPin("0000");
    }

    expect(mockVerifyPin).toHaveBeenCalledTimes(6);

    // Reset the spy count so we can assert it stays at 0 for the 7th attempt.
    mockVerifyPin.mockClear();

    // 7th attempt — the lockout gate must fire before verifyPin is reached.
    await submitPin("0000");

    // verifyPin must NOT have been called on this attempt.
    expect(mockVerifyPin).not.toHaveBeenCalled();

    // The displayed error must signal a lockout (contains "locked" or seconds).
    const errorText = screen.getByText(/locked|seconds/i);
    expect(errorText).toBeTruthy();
  },
  15000, // generous timeout for 7 sequential async submissions
);
