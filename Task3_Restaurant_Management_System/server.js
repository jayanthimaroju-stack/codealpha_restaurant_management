// CodeAlpha Backend Development Internship - Task 3: Restaurant Management System
// Stack: Node.js + Express + SQLite

const express = require("express");
const path = require("path");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3002;
app.use(express.json());

const db = new sqlite3.Database(path.join(__dirname, "restaurant.db"), (err) => {
  if (err) return console.error("DB connection error:", err.message);
  console.log("Connected to SQLite database (restaurant.db)");
});

// ---------- Schema ----------
db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tables (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_number INTEGER UNIQUE NOT NULL,
      capacity INTEGER DEFAULT 4,
      status TEXT DEFAULT 'available' -- available | occupied | reserved
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_name TEXT UNIQUE NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      unit TEXT DEFAULT 'units',
      low_stock_threshold REAL DEFAULT 5
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT,
      price REAL NOT NULL,
      inventory_id INTEGER,
      quantity_required REAL DEFAULT 1,
      FOREIGN KEY (inventory_id) REFERENCES inventory(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id INTEGER NOT NULL,
      status TEXT DEFAULT 'placed', -- placed | preparing | served | completed | cancelled
      total REAL DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (table_id) REFERENCES tables(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id),
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    )
  `);
});

// ======================= TABLES =======================
app.post("/api/tables", (req, res) => {
  const { table_number, capacity } = req.body;
  if (!table_number) return res.status(400).json({ error: "table_number is required." });
  db.run(
    "INSERT INTO tables (table_number, capacity) VALUES (?, ?)",
    [table_number, capacity || 4],
    function (err) {
      if (err) return res.status(500).json({ error: err.message.includes("UNIQUE") ? "Table number already exists." : "Database error." });
      res.status(201).json({ id: this.lastID, table_number, capacity: capacity || 4, status: "available" });
    }
  );
});

app.get("/api/tables", (req, res) => {
  db.all("SELECT * FROM tables ORDER BY table_number", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Database error." });
    res.json(rows);
  });
});

// Check availability / reserve a table
app.post("/api/tables/:id/reserve", (req, res) => {
  db.get("SELECT * FROM tables WHERE id = ?", [req.params.id], (err, table) => {
    if (err) return res.status(500).json({ error: "Database error." });
    if (!table) return res.status(404).json({ error: "Table not found." });
    if (table.status !== "available") return res.status(409).json({ error: `Table is currently ${table.status}.` });

    db.run("UPDATE tables SET status = 'reserved' WHERE id = ?", [req.params.id], (err2) => {
      if (err2) return res.status(500).json({ error: "Database error." });
      res.json({ message: `Table ${table.table_number} reserved.` });
    });
  });
});

app.post("/api/tables/:id/free", (req, res) => {
  db.run("UPDATE tables SET status = 'available' WHERE id = ?", [req.params.id], function (err) {
    if (err) return res.status(500).json({ error: "Database error." });
    if (this.changes === 0) return res.status(404).json({ error: "Table not found." });
    res.json({ message: "Table marked available." });
  });
});

// ======================= INVENTORY =======================
app.post("/api/inventory", (req, res) => {
  const { item_name, quantity, unit, low_stock_threshold } = req.body;
  if (!item_name) return res.status(400).json({ error: "item_name is required." });
  db.run(
    "INSERT INTO inventory (item_name, quantity, unit, low_stock_threshold) VALUES (?, ?, ?, ?)",
    [item_name, quantity || 0, unit || "units", low_stock_threshold || 5],
    function (err) {
      if (err) return res.status(500).json({ error: err.message.includes("UNIQUE") ? "Item already exists." : "Database error." });
      res.status(201).json({ id: this.lastID, item_name, quantity: quantity || 0 });
    }
  );
});

app.get("/api/inventory", (req, res) => {
  db.all("SELECT * FROM inventory ORDER BY item_name", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Database error." });
    const withAlerts = rows.map((r) => ({ ...r, low_stock: r.quantity <= r.low_stock_threshold }));
    res.json(withAlerts);
  });
});

app.get("/api/inventory/alerts", (req, res) => {
  db.all("SELECT * FROM inventory WHERE quantity <= low_stock_threshold", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Database error." });
    res.json(rows);
  });
});

// ======================= MENU =======================
app.post("/api/menu", (req, res) => {
  const { name, category, price, inventory_id, quantity_required } = req.body;
  if (!name || price == null) return res.status(400).json({ error: "name and price are required." });
  db.run(
    "INSERT INTO menu_items (name, category, price, inventory_id, quantity_required) VALUES (?, ?, ?, ?, ?)",
    [name, category || "", price, inventory_id || null, quantity_required || 1],
    function (err) {
      if (err) return res.status(500).json({ error: "Database error." });
      res.status(201).json({ id: this.lastID, name, category, price });
    }
  );
});

app.get("/api/menu", (req, res) => {
  db.all("SELECT * FROM menu_items ORDER BY category, name", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Database error." });
    res.json(rows);
  });
});

// ======================= ORDERS =======================
// Place an order: { tableId, items: [{ menuItemId, quantity }] }
app.post("/api/orders", (req, res) => {
  const { tableId, items } = req.body;
  if (!tableId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "tableId and a non-empty items array are required." });
  }

  db.get("SELECT * FROM tables WHERE id = ?", [tableId], (err, table) => {
    if (err) return res.status(500).json({ error: "Database error." });
    if (!table) return res.status(404).json({ error: "Table not found." });

    const menuIds = items.map((i) => i.menuItemId);
    const placeholders = menuIds.map(() => "?").join(",");

    db.all(`SELECT * FROM menu_items WHERE id IN (${placeholders})`, menuIds, (err2, menuRows) => {
      if (err2) return res.status(500).json({ error: "Database error." });
      if (menuRows.length !== items.length) return res.status(404).json({ error: "One or more menu items not found." });

      const menuMap = Object.fromEntries(menuRows.map((m) => [m.id, m]));

      // Check inventory availability
      const shortages = [];
      const invNeeds = {}; // inventory_id -> total quantity needed
      for (const item of items) {
        const menuItem = menuMap[item.menuItemId];
        if (menuItem.inventory_id) {
          const needed = menuItem.quantity_required * item.quantity;
          invNeeds[menuItem.inventory_id] = (invNeeds[menuItem.inventory_id] || 0) + needed;
        }
      }

      const invIds = Object.keys(invNeeds);
      const checkInventory = (cb) => {
        if (invIds.length === 0) return cb([]);
        const ph = invIds.map(() => "?").join(",");
        db.all(`SELECT * FROM inventory WHERE id IN (${ph})`, invIds, (err3, invRows) => {
          if (err3) return res.status(500).json({ error: "Database error." });
          for (const inv of invRows) {
            if (inv.quantity < invNeeds[inv.id]) {
              shortages.push({ item: inv.item_name, available: inv.quantity, needed: invNeeds[inv.id] });
            }
          }
          cb(invRows);
        });
      };

      checkInventory((invRows) => {
        if (shortages.length > 0) {
          return res.status(409).json({ error: "Insufficient stock for one or more items.", shortages });
        }

        const total = items.reduce((sum, item) => sum + menuMap[item.menuItemId].price * item.quantity, 0);

        db.run("INSERT INTO orders (table_id, total) VALUES (?, ?)", [tableId, total], function (err4) {
          if (err4) return res.status(500).json({ error: "Database error." });
          const orderId = this.lastID;

          const stmt = db.prepare("INSERT INTO order_items (order_id, menu_item_id, quantity, price) VALUES (?, ?, ?, ?)");
          for (const item of items) {
            const menuItem = menuMap[item.menuItemId];
            stmt.run(orderId, item.menuItemId, item.quantity, menuItem.price);
          }
          stmt.finalize();

          // Deduct inventory
          for (const invId of invIds) {
            db.run("UPDATE inventory SET quantity = quantity - ? WHERE id = ?", [invNeeds[invId], invId]);
          }

          // Mark table occupied
          db.run("UPDATE tables SET status = 'occupied' WHERE id = ?", [tableId]);

          res.status(201).json({ orderId, tableId, total, status: "placed" });
        });
      });
    });
  });
});

app.get("/api/orders/:id", (req, res) => {
  db.get("SELECT * FROM orders WHERE id = ?", [req.params.id], (err, order) => {
    if (err) return res.status(500).json({ error: "Database error." });
    if (!order) return res.status(404).json({ error: "Order not found." });

    db.all(
      `SELECT oi.quantity, oi.price, m.name FROM order_items oi JOIN menu_items m ON m.id = oi.menu_item_id WHERE oi.order_id = ?`,
      [req.params.id],
      (err2, itemRows) => {
        if (err2) return res.status(500).json({ error: "Database error." });
        res.json({ ...order, items: itemRows });
      }
    );
  });
});

app.get("/api/orders", (req, res) => {
  db.all("SELECT * FROM orders ORDER BY created_at DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: "Database error." });
    res.json(rows);
  });
});

// Update order status (placed -> preparing -> served -> completed | cancelled)
app.put("/api/orders/:id/status", (req, res) => {
  const { status } = req.body;
  const valid = ["placed", "preparing", "served", "completed", "cancelled"];
  if (!valid.includes(status)) return res.status(400).json({ error: `status must be one of: ${valid.join(", ")}` });

  db.run("UPDATE orders SET status = ? WHERE id = ?", [status, req.params.id], function (err) {
    if (err) return res.status(500).json({ error: "Database error." });
    if (this.changes === 0) return res.status(404).json({ error: "Order not found." });

    if (status === "completed" || status === "cancelled") {
      db.get("SELECT table_id FROM orders WHERE id = ?", [req.params.id], (err2, row) => {
        if (!err2 && row) db.run("UPDATE tables SET status = 'available' WHERE id = ?", [row.table_id]);
      });
    }
    res.json({ message: `Order status updated to ${status}.` });
  });
});

// ======================= REPORTS (optional) =======================
app.get("/api/reports/sales", (req, res) => {
  db.get(
    `SELECT COUNT(*) AS total_orders, COALESCE(SUM(total),0) AS total_revenue
     FROM orders WHERE status != 'cancelled'`,
    [],
    (err, row) => {
      if (err) return res.status(500).json({ error: "Database error." });
      res.json(row);
    }
  );
});

app.get("/", (req, res) => {
  res.send("Restaurant Management System API is running. See README.md for available endpoints.");
});

app.listen(PORT, () => {
  console.log(`Restaurant Management System running at http://localhost:${PORT}`);
});
