/**
 * UI test for StoreManagementScreen — Bug 4 (Requirement 2.4)
 *
 * The fake phone-hotspot host button must be removed and replaced with guidance
 * text that directs owners to create a PC-hosted store instead.
 *
 * Property 4 — No Phone Hotspot Button; PC Host Guidance Visible
 * Validates: Requirements 2.4
 */

import React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";
import { DARK_COLORS } from "../constants/colors";
import { MartTrackContext } from "../state/MartTrackContext";
import StoreManagementScreen from "./StoreManagementScreen";

// ── Module mocks ─────────────────────────────────────────────────────────────

jest.mock("expo-network", () => ({
  getIpAddressAsync: jest.fn().mockResolvedValue("192.168.1.5"),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn().mockReturnValue("00000000-0000-0000-0000-000000000000"),
}));

jest.mock("../services/stores", () => ({
  removeStore: jest.fn().mockResolvedValue(undefined),
  setStoreAccessToken: jest.fn().mockResolvedValue(undefined),
  addRemoteStore: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("../services/storeClient", () => ({
  createJoinToken: jest.fn().mockResolvedValue("token-abc"),
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

const ownerStore = {
  id: "owner-shop-1",
  name: "My Shop",
  location: "device",
  role: "owner",
};

function renderAsOwner() {
  return render(
    <MartTrackContext.Provider
      value={{
        stores: [ownerStore],
        activeStore: ownerStore,
        switchStore: jest.fn().mockResolvedValue(undefined),
        refreshStores: jest.fn().mockResolvedValue(undefined),
        isOwner: true,
        colors: DARK_COLORS,
      }}
    >
      <StoreManagementScreen onNavigate={jest.fn()} />
    </MartTrackContext.Provider>,
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

test("hotspot host button is absent and PC host guidance is present for owners", async () => {
  renderAsOwner();

  // Wait for initial async effects (refreshStores, getIpAddressAsync) to settle.
  await waitFor(() => {
    expect(screen.getByText("My Stores")).toBeTruthy();
  });

  // Requirement 2.4: the phone hotspot host button must be gone.
  expect(screen.queryByText(/hotspot host/i)).toBeNull();

  // Requirement 2.4: a guidance text about using the PC-host flow must be present.
  // The expected text is: "To host from a PC, create a PC-hosted store from the
  // Create a store screen and run the API server on your computer."
  expect(screen.queryByText(/PC.*host|host.*PC/i)).not.toBeNull();
});
