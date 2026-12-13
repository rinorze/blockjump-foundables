-- PostgreSQL equivalent of migrations/004_documents.sql.
CREATE TABLE documents(
  activity BIGINT PRIMARY KEY REFERENCES activity(id),
  sha256 TEXT NOT NULL CHECK(length(sha256)=64)
);
