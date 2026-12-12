# ohMyCafe — Bakery & Café Management System

A lightweight F&B management web app built for the BINUS **COMP6799001 – Database Technology** group project (topic: *F&B Management*).

**Live demo:** https://vrenjes232.github.io/ohMyCafe/

## Database (3NF) used by the app

| Table | Primary key | Notes |
|---|---|---|
| `cashiers` | `cashier_id` (`EMP-XX`) | Staff who handle orders |
| `customers` | `customer_id` (`CUST-XXX`) | Includes `membership_tier` (Regular / Silver / Gold) |
| `items` | `item_id` (`ITM-XX`) | Menu items with `category` and `unit_price_idr` |
| `transactions` | `transaction_id` (integer) | FK to `customers` and `cashiers`; has `payment_method` |
| `transaction_details` | `(transaction_id, item_id)` | Order lines with `quantity` |

Derived values (line subtotal, order total, shift, weekday/weekend, spend per customer, etc.) are computed from these tables and are never stored.

## Features

- Dashboard with revenue, orders, average order value and top menu items
- Orders ledger with search, filters, multi-item order builder and receipt view
- Menu catalogue, customers and cashiers management (create / edit / delete)
- Primary-key uniqueness checks and foreign-key delete protection (restrict / cascade)
- Sales & Insights: live store data and full-season archive (9,465 orders)
- Data stored in the browser (`localStorage`), seeded from `web/data.js`, with a **Reset Demo Data** button

## Run locally

```bash
python -m http.server 8080 --directory web
```

Then open http://localhost:8080.
