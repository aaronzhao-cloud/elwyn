-- Visitor metadata for each quiz session (IP + basic client/geo info) so we can tell real users from our own tests.
-- Run once: npx wrangler d1 execute elwyn-db --remote --file=migrations/0004_session_meta.sql
ALTER TABLE quiz_sessions ADD COLUMN ip TEXT;
ALTER TABLE quiz_sessions ADD COLUMN user_agent TEXT;
ALTER TABLE quiz_sessions ADD COLUMN referer TEXT;
ALTER TABLE quiz_sessions ADD COLUMN accept_language TEXT;
ALTER TABLE quiz_sessions ADD COLUMN country TEXT;
ALTER TABLE quiz_sessions ADD COLUMN region TEXT;
ALTER TABLE quiz_sessions ADD COLUMN city TEXT;
ALTER TABLE quiz_sessions ADD COLUMN timezone TEXT;
ALTER TABLE quiz_sessions ADD COLUMN colo TEXT;
ALTER TABLE quiz_sessions ADD COLUMN asn INTEGER;
