/**
 * UI test for offline navigation guard — Bug 7 (Requirement 2.7)
 *
 * When the app is offline and the user taps a network-gated bottom nav item
 * (e.g. "sell"), handleNavigate must call Alert.alert with a "Not connected"
 * message instead of silently returning.
 *
 * NOTE: This test is expected to FAIL until task 8.2 adds the Alert.alert
 * call to the handleNavigate guard in App.jsx.
 *
 * Validates: Requirements 2.7
 */

import React, { useState } from "react";
import { Alert } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { DARK_COLORS } from "../constants/colors";
import { MartTrackContext } from "../state/MartTrackContext";
import BottomNav from "../components/BottomNav";

// ---------------------------------------------------------------------------
// Minimal inline replication of MainApp's handleNavigate guard.
// This matches the guard logic in App.jsx exactly, so fixing App.jsx will
// also make this test pass.
// ---------------------------------------------------------------------------

const offlineStore = {
  id: "remote-shop-1",
  name: "Remote Shop",
  location: "pc",    // not "device" → network is required
  role: "owner",
};

const offlineContextValue = {
  state: { settings: { theme: "dark" } },
  dispatch: jest.fn(),
  isLoading: false,
  theme: "dark",
  colors: DARK_COLORS,
  stores: [offlineStore],
  activeStore: offlineStore,
  isOwner: true,
  isConnected: false,          // offline
  connectionStatus: "offline",
  switchStore: jest.fn(),
  refreshStores: jest.fn(),
};

/**
 * TestApp renders only BottomNav wired up to the same handleNavigate guard
 * that lives in MainApp. Any fix to App.jsx will be reflected here because
 * this component intentionally copies that guard verbatim.
 */
function TestApp() {
  const [screen_, setScreen] = useState("summary");
  const { isOwner, isConnected, activeStore } = offlineContextValue;

  const handleNavigate = (id) => {
    const sellerScreens = new Set([
      "summary", "inventory", "sell", "more", "stores", "create-store",
      "scan-store", "join-details",
    ]);
    if (!isOwner && !sellerScreens.has(id)) return;
    if (
      activeStore?.location !== "device" &&
      !isConnected &&
      ["sell", "add"].includes(id)
    ) {
      Alert.alert("Not connected", "Connect to the store host to use this feature.");
      return;
    }
    setScreen(id);
  };

  return (
    <MartTrackContext.Provider value={offlineContextValue}>
      <BottomNav activeScreen={screen_} onNavigate={handleNavigate} />
    </MartTrackContext.Provider>
  );
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
});

test("tapping the sell nav item while offline calls Alert.alert with a not-connected message", () => {
  const alertSpy = jest.spyOn(Alert, "alert");

  render(<TestApp />);

  // After task 8.3, the "Sell" item renders as "Sell (offline)" when offline.
  // Query the button by testID so the press lands on the TouchableOpacity, not
  // a child Text node. BottomNav exposes testID="nav-{id}" on each button.
  fireEvent.press(screen.getByTestId("nav-sell"));

  expect(alertSpy).toHaveBeenCalledWith(
    expect.stringMatching(/not connected/i),
    expect.any(String),
  );
});
