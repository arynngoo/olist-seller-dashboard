// db.js: one shared connection to SQL Server, used by every routes file.
// Settings come from .env (never put the password here).
require('dotenv').config();
const sql = require('mssql');

const pool = new sql.ConnectionPool({
  server: process.env.SQL_SERVER,
  database: process.env.SQL_DATABASE, // olist (read-only for us)
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  options: { encrypt: true, trustServerCertificate: true },
  connectionTimeout: 15000,
});
const ready = pool.connect();

// Use it like this inside a route:
//   const result = await query('SELECT ... WHERE customer_state = @state', { state: req.query.state });
//   res.json(result.recordset);
// Each value in `params` is sent as a parameter (@name), never glued into the SQL text.
async function query(text, params = {}) {
  await ready;
  const request = pool.request();
  for (const [name, value] of Object.entries(params)) request.input(name, value);
  return request.query(text);
}

// Our team's own database (we can create tables and save data there).
// Write table names as `${TEAM_DB}.dbo.team12_watchlist`, for example.
const TEAM_DB = process.env.TEAM || 'team12';

module.exports = { sql, pool, ready, query, TEAM_DB };
