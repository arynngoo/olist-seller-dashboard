// Feature 2: late deliveries compared with low review scores (+ the save feature).
// Owner: (groupmate's name). Routes here are served under /api/delivery/...
// Saved data goes in our own database, e.g. ${TEAM_DB}.dbo.team12_flags. Never touch olist or other tables.
const express = require('express');
const { query, TEAM_DB } = require('../db');

const router = express.Router();

// GET /api/delivery/ping: placeholder so the page can check this file is wired up.
// Replace with the real Feature 2 routes (for example GET /api/delivery/late-vs-reviews).
router.get('/ping', (req, res) => res.json({ feature: 'delivery', ready: false }));

module.exports = router;
