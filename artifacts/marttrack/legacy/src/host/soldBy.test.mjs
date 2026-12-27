import test from "node:test";
import assert from "node:assert/strict";
import { createStoreHost } from "./storeHost.js";
import { getSellerSummary } from "../domain/team.js";

const state = () => ({
  schemaVersion: 3,
  items: [{ id: 1, item_name: "Sugar sachet", target_price_per_unit: 200, sell_unit_type: "unit" }],
  batches: [{ id: 1, item_id: 1, initial_qty: 10, qty_remaining: 10, cost_per_unit: 50, timestamp: "2026-01-01T00:00:00.000Z" }],
  sales: [], editHistory: [], suppliers: [],
  counters: { itemId: 2, batchId: 2, saleId: 1, editId: 1, supplierId: 1 },
  settings: {}, lastActionError: null,
});
const members = [
  { id: "owner-1", role: "owner", name: "Kennedy" },
  { id: "seller-1", role: "seller", name: "Ama" },
];
const sell = (memberId, actionId, payload) => ({
  memberId, actionId, type: "RECORD_SALE",
  payload: { itemId: 1, quantity: 3, sellingPrice: 150, ...payload },
});

test("a sale is stamped with the seller, and the owner can see it", async () => {
  const host = createStoreHost({ initialState: state(), members });
  const result = await host.submitAction(sell("seller-1", "sold-by-test-01"));
  assert.equal(result.ok, true);
  const sale = host.getSnapshot("owner-1").state.sales[0];
  assert.equal(sale.sold_by_id, "seller-1");
  assert.equal(sale.sold_by_name, "Ama");
  assert.equal(sale.profit, 300);
  assert.equal(sale.list_price, 200);
  assert.equal(sale.sale_price, 150);
});

test("a seller cannot fake who made the sale", async () => {
  const host = createStoreHost({ initialState: state(), members });
  await host.submitAction(sell("seller-1", "sold-by-test-02", { actorId: "owner-1", actorName: "Kennedy" }));
  const sale = host.getSnapshot("owner-1").state.sales[0];
  assert.equal(sale.sold_by_id, "seller-1");
  assert.equal(sale.sold_by_name, "Ama");
});

test("sellers never receive sales, cost, or profit", async () => {
  const host = createStoreHost({ initialState: state(), members });
  await host.submitAction(sell("seller-1", "sold-by-test-03"));
  const snapshot = host.getSnapshot("seller-1").state;
  assert.deepEqual(snapshot.sales, []);
  assert.equal(JSON.stringify(snapshot).includes("cost_per_unit"), false);
  assert.equal(JSON.stringify(snapshot).includes("profit"), false);
});

test("the audit history names who sold and who processed a return", async () => {
  const host = createStoreHost({ initialState: state(), members });
  await host.submitAction(sell("seller-1", "sold-by-test-04"));
  await host.submitAction({ memberId: "owner-1", actionId: "sold-by-test-05", type: "PROCESS_RETURN", payload: { saleId: 1, returnQty: 1, reason: "damaged" } });
  const history = host.getSnapshot("owner-1").state.editHistory;
  assert.match(history.find(e => e.action === "SALE").details, /sold by Ama/);
  assert.match(history.find(e => e.action === "RETURN").details, /Processed by Kennedy/);
});

test("seller summary groups sales per person and keeps old sales as 'Not recorded'", () => {
  const rows = getSellerSummary([
    { sold_by_id: "a", sold_by_name: "Ama", qty_sold: 3, revenue: 450, profit: 300 },
    { sold_by_id: "a", sold_by_name: "Ama", qty_sold: 1, revenue: 150, profit: 100 },
    { sold_by_id: "b", sold_by_name: "Ben", qty_sold: 2, revenue: 100, profit: 20 },
    { qty_sold: 1, sale_price: 10, profit: 4 },
  ]);
  assert.equal(rows[0].name, "Ama");
  assert.equal(rows[0].units, 4);
  assert.equal(rows[0].revenue, 600);
  assert.equal(rows[0].profit, 400);
  assert.equal(rows.find(r => r.id === "unattributed").name, "Not recorded");
  assert.equal(rows.length, 3);
});

test("a stock rejection is marked REJECTED, not a failure of the host", async () => {
  const host = createStoreHost({ initialState: state(), members });
  const result = await host.submitAction(sell("seller-1", "reject-test-01", { quantity: 99 }));
  assert.equal(result.ok, false);
  assert.equal(result.code, "REJECTED");
});
