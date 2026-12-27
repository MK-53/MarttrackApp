/**
 * UI test for ShowStoreQrScreen — Bug 3 (Requirement 2.3)
 *
 * When createJoinToken rejects (server unreachable), the screen must NOT render a
 * QRCode element and MUST render an error message. No fallback QR token is acceptable.
 *
 * Property 3 — No Fallback Token Display
 * Validates: Requirements 2.3
 */

import React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";
import { DARK_COLORS } from "../constants/colors";
import { MartTrackContext } from "../state/MartTrackContext";
import ShowStoreQrScreen from "./ShowStoreQrScreen";

// ── Module mocks ────────────────────────────────────────────────────────────

jest.mock("../services/storeClient", () => ({
  createJoinToken: jest.fn().mockRejectedValue(new Error("unreachable")),
}));

jest.mock("../services/stores", () => ({
  getStoreAccessToken: jest.fn().mockResolvedValue("owner-token-abc"),
  setStoreAccessToken: jest.fn().mockResolvedValue(undefined),
  addRemoteStore: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("expo-network", () => ({
  getIpAddressAsync: jest.fn().mockResolvedValue("192.168.1.99"),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn().mockReturnValue("00000000-0000-0000-0000-000000000000"),
}));

// react-native-qrcode-svg is a native module; jest-expo doesn't auto-mock it.
// We provide a minimal stand-in so the test can assert it is *absent*.
jest.mock("react-native-qrcode-svg", () => {
  const React = require("react");
  const { View } = require("react-native");
  const QRCode = props => React.createElement(View, { testID: "qrcode-element", ...props });
  return QRCode;
});

// ── Helpers ─────────────────────────────────────────────────────────────────

const deviceLocalStore = {
  id: "local-my-shop",
  name: "My Shop",
  location: "device",
  serverUrl: "http://192.168.1.100:3000", // has serverUrl so createJoinToken is reached
};

function renderScreen() {
  return render(
    <MartTrackContext.Provider
      value={{
        activeStore: deviceLocalStore,
        refreshStores: jest.fn().mockResolvedValue(undefined),
        colors: DARK_COLORS,
        isOwner: true,
      }}
    >
      <ShowStoreQrScreen onNavigate={jest.fn()} />
    </MartTrackContext.Provider>,
  );
}

// ── Test ─────────────────────────────────────────────────────────────────────

test("shows an error and no QR code when createJoinToken fails for a device-local store", async () => {
  renderScreen();

  // Wait for the async refresh() to finish: loading stops and the Refresh button re-enables.
  await waitFor(
    () => {
      const btn = screen.getByText("Refresh QR code");
      // The button should not be loading/disabled once refresh() has settled.
      expect(btn).toBeTruthy();
      // The disabled prop on the containing Pressable: loading=false means no "…" in label.
      // Simpler: just confirm the "Preparing invitation…" placeholder is gone.
      expect(screen.queryByText("Preparing invitation…")).toBeNull();
    },
    { timeout: 8000 },
  );

  // After refresh settles: no QRCode element in the tree.
  expect(screen.queryByTestId("qrcode-element")).toBeNull();

  // Exact error message required by Requirement 2.3.
  expect(
    screen.queryByText(
      "Cannot reach the store server. Make sure the PC is running and on the same network, then tap Refresh."
    )
  ).not.toBeNull();
}, 10000);
