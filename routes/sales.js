// Feature 1: sales overview by product category and by customer state,
// plus the numbers behind the dashboard charts. Served under /api/sales/...
//
// Every query follows the rules in README.md:
//   sales      = SUM(order_items.price), no shipping, canceled/unavailable orders left out
//   orders     = COUNT(DISTINCT order_id)  (an order with 3 items is still 1 order)
//   category   = English name, else Portuguese name, else 'unknown'
//   state      = the customer's state
// All adding up (SUM, COUNT, GROUP BY) happens in SQL Server, not in JavaScript.
const express = require('express');
const { query } = require('../db');

const router = express.Router();

// The rows every sales query starts from: one row per order item, with its order,
// customer state and category. @state and @category are optional filters:
// an empty value means "all". They are always sent as parameters.
const SALES_ROWS = `
  FROM dbo.order_items i
  JOIN dbo.orders o     ON o.order_id = i.order_id
  JOIN dbo.customers c  ON c.customer_id = o.customer_id
  LEFT JOIN dbo.products p              ON p.product_id = i.product_id
  LEFT JOIN dbo.category_translation t  ON t.product_category_name = p.product_category_name
  WHERE o.order_status NOT IN ('canceled', 'unavailable')
    AND (@state = '' OR c.customer_state = @state)
    AND (@category = '' OR COALESCE(t.product_category_name_english, p.product_category_name, 'unknown') = @category)
`;
const CATEGORY = `COALESCE(t.product_category_name_english, p.product_category_name, 'unknown')`;

// Read ?state= and ?category= from the URL. State must be 2 letters; category is
// letters, digits and underscores (like "bed_bath_table"). Anything else means "all".
function filters(req) {
  const state = String(req.query.state || '').toUpperCase();
  const category = String(req.query.category || '');
  return {
    state: /^[A-Z]{2}$/.test(state) ? state : '',
    category: /^[a-z0-9_]{1,60}$/.test(category) ? category : '',
  };
}

// Wrap a route so any database error becomes a clear JSON message instead of a crash.
function handle(fn) {
  return async (req, res) => {
    try {
      res.json(await fn(req));
    } catch (err) {
      console.error(err.message);
      res.status(500).json({ error: 'The sales query failed. Are you on UW Wi-Fi or Husky OnNet?' });
    }
  };
}

// GET /api/sales/summary?state=SP&category=toys
// Headline numbers: total sales, orders, items, customers, average order value.
router.get('/summary', handle(async req => {
  const r = await query(`
    SELECT ROUND(SUM(i.price), 2)                AS sales,
           COUNT(DISTINCT o.order_id)            AS orders,
           COUNT(*)                              AS items,
           COUNT(DISTINCT c.customer_unique_id)  AS customers,
           ROUND(SUM(i.price) / NULLIF(COUNT(DISTINCT o.order_id), 0), 2) AS avg_order_value
    ${SALES_ROWS}`, filters(req));
  return r.recordset[0];
}));

// GET /api/sales/by-category?state=SP
// One row per category, biggest sales first.
router.get('/by-category', handle(async req => {
  const r = await query(`
    SELECT ${CATEGORY}                    AS category,
           ROUND(SUM(i.price), 2)         AS sales,
           COUNT(DISTINCT o.order_id)     AS orders,
           COUNT(*)                       AS items,
           ROUND(AVG(i.price), 2)         AS avg_item_price
    ${SALES_ROWS}
    GROUP BY ${CATEGORY}
    ORDER BY sales DESC`, filters(req));
  return r.recordset;
}));

// GET /api/sales/by-state?category=toys
// One row per customer state, biggest sales first.
router.get('/by-state', handle(async req => {
  const r = await query(`
    SELECT c.customer_state               AS state,
           ROUND(SUM(i.price), 2)         AS sales,
           COUNT(DISTINCT o.order_id)     AS orders,
           COUNT(DISTINCT c.customer_unique_id) AS customers,
           ROUND(SUM(i.price) / COUNT(DISTINCT o.order_id), 2) AS avg_order_value
    ${SALES_ROWS}
    GROUP BY c.customer_state
    ORDER BY sales DESC`, filters(req));
  return r.recordset;
}));

// GET /api/sales/monthly?state=SP&category=toys
// One row per month of purchase ("2017-11"), oldest first. Used by the dashboard.
router.get('/monthly', handle(async req => {
  const r = await query(`
    SELECT CONVERT(char(7), o.order_purchase_timestamp, 126) AS month,
           ROUND(SUM(i.price), 2)         AS sales,
           COUNT(DISTINCT o.order_id)     AS orders
    ${SALES_ROWS}
    GROUP BY CONVERT(char(7), o.order_purchase_timestamp, 126)
    ORDER BY month`, filters(req));
  return r.recordset;
}));

module.exports = router;
