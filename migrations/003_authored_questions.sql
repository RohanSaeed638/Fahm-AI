-- Instructor-authored questions, scoped to a class. `body` holds the full Question definition
-- (the same shape as built-in questions) and is validated before status can become 'published'.
CREATE TABLE authored_questions (
  id          text PRIMARY KEY,                       -- 'c-<uuid>'; referenced by attempts.question_id
  class_id    uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  author_id   uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id  text NOT NULL,
  status      text NOT NULL CHECK (status IN ('draft', 'published', 'retired')),
  body        jsonb NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX authored_questions_class_idx ON authored_questions (class_id, status);
