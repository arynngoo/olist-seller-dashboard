# Olist Seller Dashboard (INFO 430, team12)

For Olist sellers and marketplace managers: how is the store doing, and do late deliveries cost us good reviews?
Built on the real Olist e-commerce data (about 100,000 orders, Brazil, Sept 2016 to Oct 2018) in SQL Server.

**🎥 Video demo:** https://drive.google.com/file/d/1Ql3gV3QpE_E3E_xGrH2Y3xy96IO0zF7J/view?usp=sharing

## Our rules

Every page uses these definitions. If you write a query, copy the SQL from this table so our numbers agree.

| Term | What it means | SQL |
|---|---|---|
| **Sales** | Sum of the item prices. Shipping (`freight_value`) is **not** included. Canceled and unavailable orders don't count. | `SUM(i.price)` from `dbo.order_items i` joined to `dbo.orders o`, `WHERE o.order_status NOT IN ('canceled','unavailable')` |
| **Number of orders** | Each order counted once, even if it has several items. | `COUNT(DISTINCT o.order_id)` (never `COUNT(*)` after joining `order_items`) |
| **Delivered order** | Status is delivered **and** it has a delivery date. Only these can be late or on time. | `o.order_status = 'delivered' AND o.order_delivered_customer_date IS NOT NULL` |
| **Late** | A delivered order that arrived on a **later day** than the estimated date. Same day counts as on time (the estimate has no time of day). | `CAST(o.order_delivered_customer_date AS date) > CAST(o.order_estimated_delivery_date AS date)` |
| **Not delivered** | Every other order (shipped, canceled, processing, …). Left out of late vs. on time, shown separately if needed. | `NOT (` the delivered rule `)` |
| **Review score of an order** | Some orders have more than one review, so we use the **average** of that order's reviews. | `SELECT order_id, AVG(CAST(review_score AS float)) AS score FROM dbo.reviews GROUP BY order_id` |
| **Low review** | Average score of **2 or less** (1 or 2 stars). | `score <= 2` |
| **Category** | The English name. If there is no translation, the Portuguese name; if there is no category at all, `unknown`. | `COALESCE(t.product_category_name_english, p.product_category_name, 'unknown')` with `LEFT JOIN dbo.category_translation t` |
| **Customer state** | The state of the customer who placed the order. | `dbo.orders o JOIN dbo.customers c ON c.customer_id = o.customer_id`, then `c.customer_state` |
| **Number of customers** | Real people, not order accounts (`customer_id` is new for every order). | `COUNT(DISTINCT c.customer_unique_id)` |

**Numbers to check against** (whole database, these rules):

| What | Number |
|---|---|
| Total sales | R$ 13,494,400.74 across 98,199 orders (shipping, not included: R$ 2,245,816.19) |
| Delivered orders | 96,470 (2,971 orders are not delivered) |
| Late orders | 6,534 (6.8% of delivered) |
| Orders with a low review | 14,449 of 98,673 reviewed orders |
| Low reviews among late orders | 62.4% (3,979 of 6,381 reviewed late orders) |
| Low reviews among on-time orders | 9.2% (8,257 of 89,443 reviewed on-time orders) |
| Customers | 96,096 people (99,441 customer_ids) |

**Data quirks we found:** 610 products (1,603 order items) have no category; 2 categories (`pc_gamer`,
`portateis_cozinha_e_preparadores_de_alimentos`) have no English name; 547 orders have more than one review,
and 202 of those have different scores; 8 orders are marked delivered but have no delivery date.

## Feature 1: Sales overview (`sales.html`)

Pick a customer state and/or a category (or click a row) to see total sales, orders, average order value and
customers, plus a table of sales by category and one by state. Every number comes from one SQL query in
`routes/sales.js`, filtered with parameters (`@state`, `@category`) and summed with `GROUP BY` in SQL Server:

| Route | What it returns |
|---|---|
| `GET /api/sales/summary?state=&category=` | totals: sales, orders, items, customers, average order value |
| `GET /api/sales/by-category?state=` | one row per category: sales, orders, items, average item price |
| `GET /api/sales/by-state?category=` | one row per customer state: sales, orders, customers, average order value |

**Check it by hand:** with no filters the page shows sales **R$ 13,494,400.74** and **98,199** orders, the same
as the table above. Then pick state SP: sales should be **R$ 5,163,867.22** from **41,125** orders. In SQL:

```sql
SELECT ROUND(SUM(i.price), 2) AS sales, COUNT(DISTINCT o.order_id) AS orders
FROM dbo.order_items i
JOIN dbo.orders o    ON o.order_id = i.order_id
JOIN dbo.customers c ON c.customer_id = o.customer_id
WHERE o.order_status NOT IN ('canceled', 'unavailable') AND c.customer_state = 'SP';
```

Note: one order can hold items from two categories, so the category rows' order counts add up to a bit more than
98,199. Sales add up exactly (each item is in one category); the 27 states add up to exactly R$ 13,494,400.74.

## Database challenge: dashboard (`dashboard.html`)

Three charts and three number tiles, each fed by an aggregate SQL query (`SUM`, `COUNT(DISTINCT ...)`,
`GROUP BY` month, category or state) that SQL Server runs over about 112,000 order items. The browser gets back
at most 74 rows per chart and only draws them; there is no adding up in JavaScript.

- **Sales per month** (`GET /api/sales/monthly`): Jan 2017 to Aug 2018. The biggest month is November 2017
  (Black Friday). Sept–Dec 2016 and Sept 2018 are left off the chart because they hold only about 300 orders.
- **Top 10 categories by sales** (`/api/sales/by-category`)
- **Sales by customer state** (`/api/sales/by-state`): São Paulo (SP) alone is 38% of all sales.

The state filter re-runs the month and category queries for that state only. Hover any bar for its exact value.

## Feature 2: Delivery & reviews, with saved flags (`delivery.html`)

Compares on-time and late delivered orders: **62.4% of reviewed late orders got a low review (1–2 stars),
vs 9.2% of on-time orders** (average score 2.27 vs 4.29). Below that, every late order is listed (longest
delay first), and you can **flag** one with a note. Flags are **saved in the database** in
`team12.dbo.team12_order_flags` (order_id, flag_status `watching`/`resolved`, note, created_at, updated_at),
so they are still there after a refresh. Routes in `routes/delivery.js`:

| Route | What it does |
|---|---|
| `GET /api/delivery/summary` | on-time vs. late: orders, reviewed orders, average score, low-review count and % |
| `GET /api/delivery/late-orders?lowReview=&flaggedOnly=` | the late orders, with delay in days, score and saved flag |
| `GET /api/delivery/flags` | the saved watchlist |
| `POST /api/delivery/flags` | save a flag (only a late delivered order can be flagged) |
| `PATCH` / `DELETE /api/delivery/flags/:orderId` | change a flag's status or note / remove it |

**Check it by hand:** the page shows **6,534** late orders (3,979 of them with a low review). In SQL:

```sql
SELECT COUNT(*) FROM dbo.orders
WHERE order_status = 'delivered' AND order_delivered_customer_date IS NOT NULL
  AND CAST(order_delivered_customer_date AS date) > CAST(order_estimated_delivery_date AS date);
```

## Run it

On UW Wi-Fi or Husky OnNet VPN: copy `.env.example` to `.env`, fill in `SQL_DATABASE=olist`, `TEAM=team12` and the
SQL password from Canvas, then `npm install`, `npm run check`, `npm start`.

| Part | Files | Owner |
|---|---|---|
| Feature 1: sales by category and state, dashboard | `routes/sales.js`, `public/sales.html`, `public/dashboard.html` | |
| Feature 2: late deliveries vs. reviews, save feature | `routes/delivery.js`, `public/delivery.html` | riwoo-kim |
| Shared: connection, home page, look, number formatting | `db.js`, `server.js`, `public/index.html`, `public/style.css`, `public/format.js` | |

Saved data goes in the `team12` database, in new tables whose names start with `team12_`.
Don't change the five tables already there (`sellers`, `products`, `order_items_big`, `stock`, `purchase`).

---

*Below: the original class starter instructions.*

# Your app on real data

Build a working web app on 5,500 real Airbnb listings (photos, prices, reviews, neighborhoods).
You bring the idea. An AI agent writes the code. Everything runs in your browser: nothing to install, no VPN.

## What you turn in

| | Who | Due | What |
|---|---|---|---|
| **Check-in: First win** (1 pt) | each student | Tuesday, December 8, 11:59 pm | a screenshot of your page showing real listings |
| **Milestone 5** (10 pts) | one per team | Wednesday, December 16, 11:59 pm | a 3 to 5 minute video (every member speaks) + your public repository link |

The video shows: the base app (2 pts), your user and two features (3 pts), your database challenge (3 pts), and building with AI: one prompt that worked, one thing the AI got wrong, how you caught it (2 pts). Full rubric on Canvas.

## Step 1 (today, on your own): the base app

You do three things. The AI agent does the rest.

**1. Open it.** Click **[Open in a codespace](https://codespaces.new/billhowe/ship-it-by-noon)**, then **Create codespace**.
*What's happening:* GitHub starts a computer for you in the cloud and shows it as VS Code in a browser tab. Node, the database driver and Copilot are already installed, so nothing goes on your laptop.
**You should see:** VS Code in a browser tab, with a box that says "Chat with Copilot". (Close any other pop-ups.) Tip: in that box, set the permissions picker to **Allow all** so the agent doesn't stop to ask before every command.

**2. Ask the agent to set up and build.** Paste this into the Copilot chat box and press Enter:

> Set up this project for me: ask me for the class password and put it in .env, set TEAM to my team (ask me), and run npm run check to make sure you can reach the database. Then look at a few real documents in sample_airbnb.listingsAndReviews and build my first page: a search box for city or neighborhood, showing the matching listings as cards with photo, name, price per night and rating. Start the app and tell me how to open it.

*What's happening:* Copilot works as an agent: it reads the files here, writes new ones and runs commands, following the rules in `AGENTS.md`. The password goes in `.env`, which never goes to GitHub. The app it builds has three parts: a web page, a small server that runs the database queries, and the class MongoDB with 5,500 Airbnb listings.
**You should see:** the agent asking for the password (it's on the Canvas Course Schedule page), then saying it connected, then new files appearing on the left. Approve what it asks to do.

**3. Open your app.** The agent gives you a link ending in `.app.github.dev`. Open it in a regular browser tab (not VS Code's preview pane). No link? Ask the agent "give me the https link to my app".
**You should see:** your own search page; search "Porto" and real listings appear. **Screenshot it: that's today's Check-in.**

**Then, on your own:** scout ideas for your team. Pick a user for an app on these listings, write 3 rules for that user in plain English (what counts as "cheap", "popular", "available"?), and ask the agent to build one feature for them.

**Later, as a team:** one person asks the agent "publish this project to a new public repository on my GitHub and add my teammates as collaborators". That repository is your team project and your portfolio piece.

Stuck anywhere? Tell the agent exactly what you see and ask what to do.

## Step 2: pick your user, add two features

Decide who your app is for, then ask the agent for two features that person would want. At least one must **save** something.
Ideas: a budget traveler (price filters, a saved trip list), a host (compare my price to similar places), a reporter (which neighborhoods have the most listings), a group trip planner (vote on places).

## Step 3: one database challenge

Pick one and show it working:
- **Fast search.** Add an index that your search uses. Show documents examined before and after (Atlas or `explain()`).
- **No double booking.** Let users book nights. Two people booking the same night at the same time must not both succeed.
- **A dashboard.** A chart page fed by an aggregation pipeline the database runs (not a loop in JavaScript).

## Tips

- One feature at a time. When something breaks, paste the error into the chat.
- When a number looks wrong, ask the agent which query produced it, then check it yourself.
- Commit and sync often, so teammates get your work and you get theirs. Split work by feature.
- Replace this README's top with your app's name, a one-line pitch, a screenshot, and your video link. That's your portfolio page.
