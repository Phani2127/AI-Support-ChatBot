-- HNSW index for FAQ similarity search (src/services/faq-retrieval.service.ts orders by
-- `embedding <=> $1::vector`, i.e. cosine distance, hence vector_cosine_ops).
-- Hand-written: Prisma cannot generate vector indexes. Same parameters as the
-- document_vectors index.
CREATE INDEX IF NOT EXISTS "faqs_embedding_hnsw_idx"
  ON "faqs" USING hnsw ("embedding" vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);
