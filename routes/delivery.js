// Feature 2: late deliveries compared with low review scores, plus saved flags.
// Served under /api/delivery/...; flags use only our existing team12 watchlist table.
// Late = delivered on a later DAY than the estimate (README rule), so delay_days is whole days.
const express = require('express');
const { query } = require('../db');

const router = express.Router();
const FLAGS_TABLE = 'team12.dbo.team12_order_flags';

const REVIEW_SCORES = `
  SELECT order_id,
         AVG(CAST(review_score AS FLOAT)) AS review_score,
         CASE WHEN AVG(CAST(review_score AS FLOAT)) <= 2 THEN 1 ELSE 0 END AS low_review
  FROM olist.dbo.reviews
  GROUP BY order_id
`;

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function handle(fn) {
  return async (req, res) => {
    try {
      res.json(await fn(req));
    } catch (err) {
      if (err.statusCode) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      console.error(err.message);
      res.status(500).json({ error: 'The delivery query failed. Are you on UW Wi-Fi or Husky OnNet?' });
    }
  };
}

function orderIdFrom(value) {
  const orderId = typeof value === 'string' ? value.trim() : '';
  if (!/^[a-f0-9]{32}$/i.test(orderId)) {
    throw httpError(400, 'Provide a valid 32-character order ID.');
  }
  return orderId;
}

function noteFrom(value) {
  if (value == null) return null;
  if (typeof value !== 'string') throw httpError(400, 'Note must be text.');
  const note = value.trim();
  if (note.length > 300) throw httpError(400, 'Note must be 300 characters or fewer.');
  return note || null;
}

function statusFrom(value, fallback = 'watching') {
  const status = value === undefined ? fallback : value;
  if (status !== 'watching' && status !== 'resolved') {
    throw httpError(400, 'Status must be watching or resolved.');
  }
  return status;
}

function booleanFilter(value, name) {
  if (value == null || value === '' || value === 'false' || value === '0') return false;
  if (value === 'true' || value === '1') return true;
  throw httpError(400, `${name} must be true or false.`);
}

function jsonBody(req) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    throw httpError(400, 'Send a JSON object.');
  }
  return req.body;
}

// GET /api/delivery/summary
// One row per delivered order, so multiple review records cannot inflate order counts.
router.get('/summary', handle(async () => {
  const r = await query(`
    WITH review_scores AS (${REVIEW_SCORES}),
    delivered_orders AS (
      SELECT o.order_id,
             CASE WHEN CAST(o.order_delivered_customer_date AS date) > CAST(o.order_estimated_delivery_date AS date)
                  THEN 'Late' ELSE 'On-time' END AS delivery_group,
             r.review_score,
             COALESCE(r.low_review, 0) AS low_review
      FROM olist.dbo.orders AS o
      LEFT JOIN review_scores AS r ON r.order_id = o.order_id
      WHERE o.order_status = 'delivered'
        AND o.order_delivered_customer_date IS NOT NULL
        AND o.order_estimated_delivery_date IS NOT NULL
    )
    SELECT delivery_group,
           COUNT(*) AS order_count,
           COUNT(review_score) AS reviewed_order_count,
           AVG(review_score) AS avg_review_score,
           SUM(low_review) AS low_review_count,
           CAST(100.0 * SUM(low_review) / NULLIF(COUNT(review_score), 0) AS FLOAT) AS low_review_percent
    FROM delivered_orders
    GROUP BY delivery_group
    ORDER BY CASE delivery_group WHEN 'On-time' THEN 0 ELSE 1 END`);
  return r.recordset;
}));

// GET /api/delivery/late-orders?lowReview=true&flaggedOnly=true
router.get('/late-orders', handle(async req => {
  const lowReview = booleanFilter(req.query.lowReview, 'lowReview');
  const flaggedOnly = booleanFilter(req.query.flaggedOnly, 'flaggedOnly');
  const r = await query(`
    WITH review_scores AS (${REVIEW_SCORES})
    SELECT o.order_id,
           DATEDIFF(day, o.order_estimated_delivery_date, o.order_delivered_customer_date) AS delay_days,
           r.review_score,
           CAST(COALESCE(r.low_review, 0) AS BIT) AS low_review,
           f.flag_status,
           f.note
    FROM olist.dbo.orders AS o
    LEFT JOIN review_scores AS r ON r.order_id = o.order_id
    LEFT JOIN ${FLAGS_TABLE} AS f ON f.order_id = o.order_id
    WHERE o.order_status = 'delivered'
      AND o.order_delivered_customer_date IS NOT NULL
      AND o.order_estimated_delivery_date IS NOT NULL
      AND CAST(o.order_delivered_customer_date AS date) > CAST(o.order_estimated_delivery_date AS date)
      AND (@lowReview = 0 OR COALESCE(r.low_review, 0) = 1)
      AND (@flaggedOnly = 0 OR f.order_id IS NOT NULL)
    ORDER BY delay_days DESC, o.order_delivered_customer_date DESC, o.order_id`,
  { lowReview, flaggedOnly });
  return r.recordset;
}));

// GET /api/delivery/flags
router.get('/flags', handle(async () => {
  const r = await query(`
    WITH review_scores AS (${REVIEW_SCORES})
    SELECT f.order_id,
           f.flag_status AS status,
           f.note,
           f.created_at,
           f.updated_at,
           DATEDIFF(day, o.order_estimated_delivery_date, o.order_delivered_customer_date) AS delay_days,
           r.review_score
    FROM ${FLAGS_TABLE} AS f
    LEFT JOIN olist.dbo.orders AS o ON o.order_id = f.order_id
    LEFT JOIN review_scores AS r ON r.order_id = f.order_id
    ORDER BY CASE f.flag_status WHEN 'watching' THEN 0 ELSE 1 END,
             f.updated_at DESC, f.order_id`);
  return r.recordset;
}));

// POST /api/delivery/flags: add or update a late delivered order's watchlist entry.
router.post('/flags', handle(async req => {
  const body = jsonBody(req);
  const orderId = orderIdFrom(body.orderId);
  const note = noteFrom(body.note);
  const status = statusFrom(body.status);
  const r = await query(`
    MERGE ${FLAGS_TABLE} WITH (HOLDLOCK) AS target
    USING (
      SELECT order_id
      FROM olist.dbo.orders
      WHERE order_id = @orderId
        AND order_status = 'delivered'
        AND order_delivered_customer_date IS NOT NULL
        AND order_estimated_delivery_date IS NOT NULL
        AND CAST(order_delivered_customer_date AS date) > CAST(order_estimated_delivery_date AS date)
    ) AS source
    ON target.order_id = source.order_id
    WHEN MATCHED THEN
      UPDATE SET flag_status = @status, note = @note, updated_at = SYSDATETIME()
    WHEN NOT MATCHED BY TARGET THEN
      INSERT (order_id, flag_status, note) VALUES (source.order_id, @status, @note)
    OUTPUT inserted.order_id, inserted.flag_status AS status, inserted.note,
           inserted.created_at, inserted.updated_at;`,
  { orderId, note, status });
  if (!r.recordset.length) throw httpError(404, 'That order is not a late delivered order.');
  return r.recordset[0];
}));

// PATCH /api/delivery/flags/:orderId: update either or both saved fields.
router.patch('/flags/:orderId', handle(async req => {
  const orderId = orderIdFrom(req.params.orderId);
  const body = jsonBody(req);
  const hasStatus = Object.prototype.hasOwnProperty.call(body, 'status');
  const hasNote = Object.prototype.hasOwnProperty.call(body, 'note');
  if (!hasStatus && !hasNote) throw httpError(400, 'Provide status, note, or both.');
  const status = hasStatus ? statusFrom(body.status) : 'watching';
  const note = hasNote ? noteFrom(body.note) : null;
  const r = await query(`
    UPDATE ${FLAGS_TABLE}
    SET flag_status = CASE WHEN @hasStatus = 1 THEN @status ELSE flag_status END,
        note = CASE WHEN @hasNote = 1 THEN @note ELSE note END,
        updated_at = SYSDATETIME()
    WHERE order_id = @orderId;
    SELECT order_id, flag_status AS status, note, created_at, updated_at
    FROM ${FLAGS_TABLE}
    WHERE order_id = @orderId`,
  { orderId, hasStatus, hasNote, status, note });
  if (!r.recordset.length) throw httpError(404, 'That order is not in the watchlist.');
  return r.recordset[0];
}));

// DELETE /api/delivery/flags/:orderId
router.delete('/flags/:orderId', handle(async req => {
  const orderId = orderIdFrom(req.params.orderId);
  const r = await query(`
    DELETE FROM ${FLAGS_TABLE} WHERE order_id = @orderId;
    SELECT @@ROWCOUNT AS deleted`,
  { orderId });
  if (!r.recordset[0].deleted) throw httpError(404, 'That order is not in the watchlist.');
  return { deleted: true };
}));

module.exports = router;
