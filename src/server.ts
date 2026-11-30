import "dotenv/config";
import type { Server } from "node:http";
import app from "./app.js";
import { getAuthConfig } from "./auth/auth.config.js";
import { warnIfDevModeLooksDeployed } from "./auth/dev-mode-check.js";
import { connectDatabase, pool } from "./config/database.js";
import { prisma } from "./config/prisma.js";
import { registerShutdown } from "./config/shutdown.js";
import { closeDocumentVectorStore } from "./document-chat/services/document-vector-store.service.js";
import { closeDocumentProcessingQueue } from "./document-chat/queues/document-processing.queue.js";

const PORT = process.env.PORT || 3000;

// How long in-flight requests (e.g. streaming answers) get to finish before sockets are cut.
const DRAIN_TIMEOUT_MS = 10_000;

/** Stop accepting connections and wait for in-flight requests to finish. */
function closeServer(server: Server): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));

    // Idle keep-alive sockets would otherwise hold close() open.
    server.closeIdleConnections();

    // Cut anything still running (long streams) after the drain window.
    setTimeout(() => server.closeAllConnections(), DRAIN_TIMEOUT_MS).unref();
  });
}

async function startServer(): Promise<void> {
  try {
    getAuthConfig(); // fail fast if JWT_SECRET is missing or weak
    warnIfDevModeLooksDeployed(); // dev mode exposes OTPs; flag it if this looks like a real deployment
    await connectDatabase();
    await prisma.$queryRaw`SELECT 1`; // fail fast if the Prisma connection is misconfigured

    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });

    registerShutdown("API", async () => {
      await closeServer(server); // 1. no new requests, finish current ones
      await closeDocumentProcessingQueue(); // 2. queue + its Redis connection
      await closeDocumentVectorStore(); // 3. LangChain vector store's own DB pool
      await prisma.$disconnect(); // 4. Prisma (relational tables)
      await pool.end(); // 5. raw pool (vector search) last, after nothing can query it
    });
  } catch (error) {
    console.error("Failed to start the server:", error);
    await pool.end().catch(() => {});
    process.exit(1);
  }
}

void startServer();
