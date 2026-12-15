// The web server: serves the pages in public/ and answers /api/... requests from SQL Server.
require('dotenv').config();
const express = require('express');
const { ready, query } = require('./db');

const app = express();
app.use(express.json()); // lets POST routes read JSON sent by the page
app.use(express.static('public'));

// Each feature has its own routes file, so teammates don't edit the same file.
app.use('/api/sales', require('./routes/sales'));       // Feature 1: sales by category and state
app.use('/api/delivery', require('./routes/delivery')); // Feature 2: late deliveries vs. low reviews

// GET /api/health: quick test that the database answers.
app.get('/api/health', async (req, res) => {
  try {
    const r = await query('SELECT COUNT(*) AS orders FROM dbo.orders');
    res.json({ ok: true, orders: r.recordset[0].orders });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ ok: false, error: 'Database not reachable (are you on UW Wi-Fi or Husky OnNet?)' });
  }
});

const PORT = process.env.PORT || 3000;
ready
  .then(() => {
    app.listen(PORT, () => {
      const link = process.env.CODESPACE_NAME
        ? `https://${process.env.CODESPACE_NAME}-${PORT}.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`
        : `http://localhost:${PORT}`;
      console.log(`App running: ${link}`);
    });
  })
  .catch(err => {
    console.error('Could not connect to SQL Server: ' + err.message);
    console.error('Check that you are on UW Wi-Fi or Husky OnNet VPN, then run npm run check.');
    process.exit(1);
  });
