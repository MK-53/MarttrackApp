/**
 * Unit test for SellScreen dispatch failure handling — Requirement 2.8
 *
 * When dispatch returns { ok: false, error: "out of stock" }, handleConfirmSale
 * must call Alert.alert with that error message and must NOT call onNavigate.
 *
 * NOTE: This test is expected to FAIL until task 9.2–9.3 rewrite
 * handleConfirmSale to await the dispatch result and branch on result.ok.
 * The current implementation uses a pendingAction state + useEffect pattern
 * that never inspects the dispatch return value.
 *
 * Validates: Requirements 2.8
 */

import React from "react";
import { Alert } from "react-native";
import { fireEvent, render, screen, act } from "@testing-library/react-native";
import { DARK_COLORS } from "../constants/colors";
import { MartTrackContext } from "../state/MartTrackContext";
import SellScreen from "./SellScreen";

// ---------------------------------------------------------------------------
// Minimal state: one item with enough stock so the sell flow reaches review
// ---------------------------------------------------------------------------
const baseState = {
  schemaVersion: 1,
  items: [
    { id: 1, item_name: "Apples", target_price_per_unit: 3, sell_unit_type: "unit" },
  ],
  batches: [
    { id: 1, item_id: 1, initial_qty: 10, qty_remaining: 10, cost_per_unit: 1.5 },
  ],
  sales: [],
  editHistory: [],
  counters: { itemId: 2, batchId: 2, saleId: 1, editId: 1 },
  settings: { theme: "dark" },
  lastActionError: null,
};

function renderSellScreen({ dispatch, onNavigate, isOwner = true } = {}) {
  const mockDispatch = dispatch ?? jest.fn().mockResolvedValue({ ok: false, error: "out of stock" });
  const mockNavigate = onNavigate ?? jest.fn();

  render(
    <MartTrackContext.Provider
      value={{
        state: baseState,
        dispatch: mockDispatch,
        isLoading: false,
        isDispatching: false,
        isOwner,
        theme: "dark",
        colors: DARK_COLORS,
      }}
    >
      <SellScreen onNavigate={mockNavigate} />
    </MartTrackContext.Provider>,
  );

  return { mockDispatch, mockNavigate };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.clearAllMocks();
});

test("handleConfirmSale — failed dispatch shows error alert and does not navigate", async () => {
  const alertSpy = jest.spyOn(Alert, "alert");
  const { mockNavigate } = renderSellScreen();

  // Step 1 — select item
  fireEvent.press(screen.getByText("Apples"));

  // Step 2 — qty input is empty; price is pre-filled with "3". Fill qty, then confirm preview.
  const inputs = screen.getAllByDisplayValue("");
  // First empty input should be the qty field
  fireEvent.changeText(inputs[0], "2");
  fireEvent.press(screen.getByText("Check the sale"));

  // Now on the review step — press confirm
  await act(async () => {
    fireEvent.press(screen.getByText("Save this sale"));
    // Allow the async dispatch and its await to settle
    await new Promise(resolve => setTimeout(resolve, 0));
  });

  // Alert must be called with a message containing the error from dispatch
  expect(alertSpy).toHaveBeenCalledWith(
    expect.any(String),
    expect.stringContaining("out of stock"),
  );

  // onNavigate must NOT have been called
  expect(mockNavigate).not.toHaveBeenCalled();
});
