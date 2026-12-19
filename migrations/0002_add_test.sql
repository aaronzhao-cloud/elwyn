-- Multi-test platform: remember which test a session belongs to.
-- Run once on the existing D1 database:
--   npx wrangler d1 execute elwyn-db --remote --file=migrations/0002_add_test.sql
ALTER TABLE quiz_sessions ADD COLUMN test TEXT NOT NULL DEFAULT 'career-fit';

CREATE INDEX IF NOT EXISTS idx_quiz_sessions_test ON quiz_sessions(test);
