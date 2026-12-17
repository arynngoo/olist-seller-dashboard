# Prompt log

One line per request to the AI: date, the prompt, what it did. (The agent adds these; fix them if they are wrong.)

- 2026-12-08: Set up .env, ran npm run check, built first page (search city/neighborhood → listing cards with photo, name, price, rating). Added server.js + public/index.html with GET /api/search.
- 2026-12-14: "Run npm run check, then show me the columns and 3 sample rows of orders, order_items, products, reviews, customers and category_translation. Don't write code yet." Ran the check (all 9 olist tables reachable) and printed each table's columns and 3 rows; no app code changed.
- 2026-12-14: "just do the stuff thats needed before i ask my group mate which part i have to switch" Switched server.js from MongoDB to SQL Server (shared connection in db.js), added separate routes/pages per feature (routes/sales.js + public/sales.html, routes/delivery.js + public/delivery.html), a home menu, and GET /api/health.
- 2026-12-14: "yes commit and create a public github repo" Committed the SQL Server setup and published it to a new public repo, github.com/arynngoo/olist-seller-dashboard (branch final-app); the class starter is kept as the "upstream" remote.
- 2026-12-16: "can you do it" (set up the project rules) Measured the data (statuses, late deliveries, review scores, sales, missing categories) and wrote the rules for sales, late, low review, category and state, with their SQL and numbers to check against, at the top of README.md.
- 2026-12-16: "just do my part" Built Feature 1 (sales.html: totals + sales by category and by state, filterable) and the dashboard (dashboard.html: sales per month, top 10 categories, sales by state), all from GROUP BY queries in routes/sales.js; documented routes and hand-check numbers in README.
- 2026-12-16: "Why can't I connect, and what should I check?" Ran `npm run check` without exposing credentials; found MongoDB authentication failure and the example password placeholder in `MONGODB_URI`, and explained the SQL/MongoDB configuration mismatch.
- 2026-12-16: "Build Feature 2 (Late deliveries vs. low review scores) and the Save/Watchlist feature only in routes/delivery.js and public/delivery.html." Verified the live Olist and team12 schemas, implemented the summary, late-order filters, and watchlist CRUD UI/API, then tested the endpoints and cleaned up the temporary test row.
- 2026-12-16: "she finished her part" Pulled the groupmate's Feature 2 + order flags, changed its "late" test from exact time to calendar day to match the README rule (6,534 late orders), tested every route incl. saving/editing/deleting a flag, and documented Feature 2 in README.
- 2026-12-16: "this is it <video link>" Added the video link to the top of README.md.
