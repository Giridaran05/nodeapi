require('dotenv').config();

const express = require('express');
const http = require('http');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);

/* ------------------------------
   Helpers: parse comma-separated origins
------------------------------- */
function parseOrigins(val) {
  if (!val) return [];
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

// Preferred env vars → fallback to localhost:5173
const CLIENT_ORIGINS = parseOrigins(
  process.env.CLIENT_URL ||
  process.env.FRONTEND_URL ||
  process.env.VITE_CLIENT ||
  "http://localhost:5173"
);

// ALWAYS pass array to CORS (Socket.IO requires this for strict mode)
const corsOriginsOption = CLIENT_ORIGINS;

/* ------------------------------
   SOCKET.IO SERVER (FIXED)
------------------------------- */
const io = new Server(server, {
  cors: {
    origin: corsOriginsOption,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  path: "/socket.io",
  pingInterval: 25000,
  pingTimeout: 60000,
});

app.set("io", io);

/* ------------------------------
   Raw body for webhooks BEFORE JSON parser
------------------------------- */
app.use(
  "/api/payment/webhook",
  express.raw({ type: "application/json" })
);

// Normal JSON parser
app.use(express.json());
app.use(cookieParser());

/* ------------------------------
   FIXED CORS MIDDLEWARE (matches socket.io)
------------------------------- */
app.use(
  cors({
    origin: corsOriginsOption,
    credentials: true,
  })
);

/* ------------------------------
   Serve frontend in production
------------------------------- */
if (process.env.NODE_ENV === "production") {
  const clientBuild = path.join(__dirname, "..", "..", "frontend", "dist");
  app.use(express.static(clientBuild));
}

/* ------------------------------
   Routes
------------------------------- */
function tryRequire(path) {
  try {
    return require(path);
  } catch {
    return null;
  }
}

const authRoutes = tryRequire("./routes/auth");
const paymentRoutes = tryRequire("./routes/payment.route");
const contactRoutes = tryRequire("./routes/contact.routes");

if (contactRoutes) app.use("/api/contact", contactRoutes);
if (authRoutes) app.use("/api/auth", authRoutes);
if (paymentRoutes) app.use("/api/payment", paymentRoutes);

/* ------------------------------
   SOCKET EVENTS (UNCHANGED)
------------------------------- */
const onlineUsers = new Map();

function getOnlineList() {
  return [...onlineUsers.values()].map((v) => v.user);
}

app.get("/api/online-users", (req, res) => {
  res.json({ online: getOnlineList() });
});

io.on("connection", (socket) => {
  console.log("Socket connected:", socket.id);

  socket.on("user:register", (data) => {
    socket.broadcast.emit("user:register", data);
  });

  socket.on("user:login", (data) => {
    const userId = data?.userId || data?.id;

    if (!userId) return;

    const key = String(userId);

    const userInfo = {
      id: key,
      email: data.email,
      name: data.name,
      role: data.role,
    };

    const record = onlineUsers.get(key) || { sockets: new Set(), user: userInfo };
    record.sockets.add(socket.id);
    record.user = userInfo;

    onlineUsers.set(key, record);
    socket.data.userId = key;

    socket.broadcast.emit("user:online", userInfo);
    socket.emit("user:online:ack", userInfo);
  });

  socket.on("user:logout", () => {
    const uid = socket.data?.userId;
    if (!uid) return;

    const entry = onlineUsers.get(uid);
    if (!entry) return;

    entry.sockets.delete(socket.id);
    if (entry.sockets.size === 0) {
      onlineUsers.delete(uid);
      io.emit("user:offline", entry.user);
    }
  });

  socket.on("disconnect", () => {
    const uid = socket.data?.userId;
    if (uid) {
      const entry = onlineUsers.get(uid);
      if (entry) {
        entry.sockets.delete(socket.id);
        if (entry.sockets.size === 0) {
          onlineUsers.delete(uid);
          io.emit("user:offline", entry.user);
        }
      }
    }
    console.log("Socket disconnected:", socket.id);
  });
});

/* ------------------------------
   DB + Server start
------------------------------- */
const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI || "";

async function startServer() {
  try {
    if (MONGO_URI) {
      await mongoose.connect(MONGO_URI);
      console.log("MongoDB connected");
    }
  } catch (err) {
    console.error("Mongo error:", err.message);
  }

  server.listen(PORT, () => {
    console.log(`Server running on ${PORT}`);
    console.log("CORS Allowed Origins:", corsOriginsOption);
  });
}

startServer();

module.exports = { app, server, io };
