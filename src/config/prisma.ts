import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { getDatabaseConfig } from "./database.js";

// Shared Prisma client for every relational table. Vector similarity / hybrid search
// (pgvector, LangChain's document_vectors table) stays on raw SQL through the pg pool
// in ./database.ts, because Prisma cannot model or query vector columns.
export const prisma = new PrismaClient({
  adapter: new PrismaPg(getDatabaseConfig()),
});

/** Prisma returns BIGINT columns as bigint; the API and JSON use plain numbers. */
export const toNumber = (value: bigint | number): number => Number(value);
