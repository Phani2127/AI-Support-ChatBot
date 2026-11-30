import express from "express";
import cors from "cors";
import helmet from "helmet";

import authRoutes from "./auth/auth.routes.js";
import { requireAuth } from "./auth/authenticate.middleware.js";
import { errorHandler, notFoundHandler } from "./auth/error-handler.js";
import chatRoutes from "./routes/chat.routes.js";
import geminiChatRoutes from "./routes/gemini-chat.routes.js";
import documentChatRoutes from "./document-chat/routes/document-chat.routes.js";

const app = express();

// Behind a reverse proxy / load balancer, set TRUST_PROXY=1 so req.ip and
// req.secure reflect the real client (used by rate limiting and HTTPS enforcement).
if (process.env.TRUST_PROXY) {
  app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
}

// Production: send plain-HTTP requests to HTTPS (HSTS is added by helmet).
if (process.env.NODE_ENV === "production" && process.env.FORCE_HTTPS !== "false") {
  app.use((req, res, next) => {
    if (req.secure) return next();
    res.redirect(308, `https://${req.headers.host}${req.originalUrl}`);
  });
}

app.use(helmet());

// Allowed browser origins, comma separated. In development the Vite dev server is
// allowed by default; in production nothing cross-origin is allowed unless listed.
const allowedOrigins = (
  process.env.CORS_ORIGIN ??
  (process.env.NODE_ENV === "development" ? "http://localhost:5173" : "")
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : false,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "100kb" }));

// Health check
app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "AI Customer Support API is running"
  });
});

// Authentication (register, login, password recovery) - public except logout / me
app.use("/api/auth", authRoutes);

// Everything below requires a valid JWT. Ownership of individual conversations is
// enforced inside each router/service.

// Chat API
app.use("/api/chat", requireAuth, chatRoutes);

// Gemini chat API (with order lookup tool)
app.use("/api/gemini-chat", requireAuth, geminiChatRoutes);

// Document chat API (upload a document, ask questions about it)
app.use("/api/document-chat", requireAuth, documentChatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
