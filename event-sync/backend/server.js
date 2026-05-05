const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const mysql = require("mysql2");
const cors = require("cors");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

const SECRET = "secret123";

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "event_db"
});

// ===== AUTH =====

// REGISTER
app.post("/register", async (req, res) => {
  const { name, email, password, role } = req.body;

  const hashed = await bcrypt.hash(password, 10);

  db.query(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashed, role || "user"],
    (err) => {
      if (err) {
        console.log("Register error:", err);
        return res.status(500).json({ message: "Registration failed" });
      }
      res.json({ message: "Registered" });
    }
  );
});

// LOGIN
app.post("/login", (req, res) => {
  const { email, password } = req.body;

  db.query("SELECT * FROM users WHERE email=?", [email], async (err, result) => {
    if (err || result.length === 0)
      return res.status(400).json({ message: "User not found" });

    const user = result[0];
    const match = await bcrypt.compare(password, user.password);

    if (!match) return res.status(400).json({ message: "Wrong password" });

    const token = jwt.sign({ id: user.id, role: user.role }, SECRET);

    res.json({ token, role: user.role });
  });
});

// ===== MIDDLEWARE =====

function verifyToken(req, res, next) {
  const token = req.headers.authorization;
  if (!token) return res.status(403).send("No token");

  try {
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).send("Invalid token");
  }
}

function isAdmin(req, res, next) {
  if (req.user.role !== "admin")
    return res.status(403).send("Admin only");
  next();
}

// ===== EVENTS =====

app.get("/events", (req, res) => {
  db.query("SELECT * FROM events ORDER BY created_at DESC", (err, result) => {
    if (err) return res.status(500).send(err);
    res.json(result);
  });
});

app.post("/event", verifyToken, isAdmin, (req, res) => {
  const { title, description, start_time, end_time } = req.body;

  db.query(
    "INSERT INTO events (title, description, start_time, end_time) VALUES (?, ?, ?, ?)",
    [title, description, start_time, end_time],
    (err, result) => {
      if (err) return res.status(500).send(err);

      const event = { id: result.insertId, title, description, start_time, end_time };
      io.emit("new_event", event);
      res.json(event);
    }
  );
});

app.delete("/event/:id", verifyToken, isAdmin, (req, res) => {
  db.query("DELETE FROM events WHERE id=?", [req.params.id], (err) => {
    if (err) return res.status(500).send(err);
    io.emit("delete_event", req.params.id);
    res.send("Deleted");
  });
});

app.put("/event/:id", verifyToken, isAdmin, (req, res) => {
  const { title, description, start_time, end_time } = req.body;

  db.query(
    "UPDATE events SET title=?, description=?, start_time=?, end_time=? WHERE id=?",
    [title, description, start_time, end_time, req.params.id],
    (err) => {
      if (err) return res.status(500).send(err);
      io.emit("update_event", { id: req.params.id, ...req.body });
      res.send("Updated");
    }
  );
});

io.on("connection", () => console.log("Connected"));

server.listen(3000, () => console.log("Server running on 3000"));