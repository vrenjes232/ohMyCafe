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

## What's in the app

**Dashboard, Orders, Menu, Customers, Cashiers**: store pages that run on the 30-order 3NF sample.
- Create / edit / delete with ID format checks, primary-key uniqueness, and foreign-key delete protection (restrict for items, customers and cashiers; cascade from an order to its lines)
- Multi-item order builder and receipt view
- Data lives in the browser (`localStorage`), seeded from `web/data.js`, with a **Reset data** button

**Business Analysis**: insights from all 9,465 orders (30 Oct 2016 to 9 Apr 2017). It has baseline metrics, monthly revenue per trading day, seven findings (each with a chart, hover details, a "Show data" table and a recommendation), and a table mapping each finding to a requirement and a web feature. Every number is computed from `web/archive.js`.

## Repository layout

| Path | Contents |
|---|---|
| `web/` | The static site (GitHub Pages) |
| `web/data.js` | 3NF sample used by the simulation |
| `web/archive.js` | Season aggregates used by the report, generated from the spreadsheet's UNF sheet |

## Run locally

```bash
python -m http.server 8080 --directory web
```

Then open http://localhost:8080.
