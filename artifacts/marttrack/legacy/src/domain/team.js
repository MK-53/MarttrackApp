export const UNATTRIBUTED = "unattributed";

// Groups sales by who sold them. Owner-only: it includes profit.
export const getSellerSummary = (sales = []) => {
  const rows = new Map();
  for (const sale of sales) {
    const id = sale.sold_by_id || UNATTRIBUTED;
    const row = rows.get(id) || {
      id,
      name: sale.sold_by_name || (id === UNATTRIBUTED ? "Not recorded" : "Unknown"),
      sales: 0,
      units: 0,
      revenue: 0,
      profit: 0,
    };
    row.sales += 1;
    row.units += sale.qty_sold;
    row.revenue += sale.revenue ?? sale.sale_price * sale.qty_sold;
    row.profit += sale.profit;
    rows.set(id, row);
  }
  return [...rows.values()]
    .map(row => ({ ...row, revenue: Number(row.revenue.toFixed(2)), profit: Number(row.profit.toFixed(2)) }))
    .sort((a, b) => b.revenue - a.revenue);
};
