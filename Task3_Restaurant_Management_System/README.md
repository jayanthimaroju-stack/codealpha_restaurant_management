# Task 3: Restaurant Management System

A backend system to manage tables, menu, orders, and inventory for a restaurant. Built with **Node.js**, **Express**, and **SQLite**.

## Features
- **Tables**: create tables, view availability, reserve/free a table.
- **Menu**: add menu items, each optionally linked to an inventory ingredient.
- **Inventory**: track stock levels; low-stock alerts.
- **Orders**: place orders for a table, auto-checks stock availability, auto-deducts inventory, computes total, updates order status (placed → preparing → served → completed/cancelled), frees the table on completion.
- **Reports**: basic sales report (total orders & revenue).

## Setup
```bash
npm install
npm start
```
Server runs at `http://localhost:3002`.

## API Endpoints

| Method | Endpoint                     | Description                          |
|--------|-------------------------------|----------------------------------------|
| POST   | `/api/tables`                 | Add a table                            |
| GET    | `/api/tables`                 | List tables                            |
| POST   | `/api/tables/:id/reserve`     | Reserve a table                        |
| POST   | `/api/tables/:id/free`        | Free a table                           |
| POST   | `/api/inventory`              | Add inventory item                     |
| GET    | `/api/inventory`               | List inventory (with low-stock flag)   |
| GET    | `/api/inventory/alerts`        | List items below their stock threshold |
| POST   | `/api/menu`                   | Add a menu item                        |
| GET    | `/api/menu`                    | List menu                              |
| POST   | `/api/orders`                  | Place an order                         |
| GET    | `/api/orders`                  | List all orders                        |
| GET    | `/api/orders/:id`              | Get order details                      |
| PUT    | `/api/orders/:id/status`       | Update order status                    |
| GET    | `/api/reports/sales`           | Sales summary report                   |

## Example Usage
```bash
# Add a table
curl -X POST http://localhost:3002/api/tables -H "Content-Type: application/json" \
  -d '{"table_number": 1, "capacity": 4}'

# Add inventory
curl -X POST http://localhost:3002/api/inventory -H "Content-Type: application/json" \
  -d '{"item_name": "Paneer", "quantity": 20, "unit": "kg", "low_stock_threshold": 5}'

# Add a menu item linked to that inventory (inventory_id from previous response)
curl -X POST http://localhost:3002/api/menu -H "Content-Type: application/json" \
  -d '{"name": "Paneer Butter Masala", "category": "Main Course", "price": 220, "inventory_id": 1, "quantity_required": 0.5}'

# Place an order
curl -X POST http://localhost:3002/api/orders -H "Content-Type: application/json" \
  -d '{"tableId": 1, "items": [{"menuItemId": 1, "quantity": 2}]}'
```

## Tech Stack
- Node.js, Express
- SQLite (via `sqlite3` package)

## Project Structure
```
Task3_Restaurant_Management_System/
├── server.js
├── package.json
└── restaurant.db   (auto-created on first run)
```
