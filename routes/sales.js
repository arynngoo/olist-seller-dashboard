// Feature 1: sales overview by product category and by customer state.
// Owner: (your name). Routes here are served under /api/sales/...
const express = require('express');
const { query } = require('../db');

const router = express.Router();

// GET /api/sales/ping: placeholder so the page can check this file is wired up.
// Replace with the real Feature 1 routes (for example GET /api/sales/by-category).
router.get('/ping', (req, res) => res.json({ feature: 'sales', ready: false }));

module.exports = router;
