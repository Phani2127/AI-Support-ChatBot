-- Remove the legacy sample table from an earlier tutorial. Nothing in the app reads or
-- writes it (document chunks live in document_vectors), and it was empty when dropped.
-- Its HNSW index and foreign key to documents are dropped with it.
DROP TABLE IF EXISTS "document_chunks";
