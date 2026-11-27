-- Fahm AI initial schema. Applied by `npm run migrate` (tracked in schema_migrations).

CREATE TABLE users (
  id          uuid PRIMARY KEY,
  email       text NOT NULL UNIQUE,
  name        text NOT NULL,
  role        text NOT NULL CHECK (role IN ('student', 'instructor', 'admin')),
  salt        text NOT NULL,
  hash        text NOT NULL,
  profile     jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token       text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- Learner model: current mastery estimate per learner and concept
CREATE TABLE concept_states (
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id        text NOT NULL,
  p                 double precision NOT NULL CHECK (p >= 0 AND p <= 1),
  attempts          integer NOT NULL DEFAULT 0,
  correct           integer NOT NULL DEFAULT 0,
  incorrect         integer NOT NULL DEFAULT 0,
  last_at           timestamptz NOT NULL,
  last_mastered_at  timestamptz,
  PRIMARY KEY (user_id, concept_id)
);

-- Append-only evidence: every mastery estimate is traceable to these rows
CREATE TABLE attempts (
  seq          bigserial NOT NULL UNIQUE,   -- stable insertion order (chronological reads)
  id           uuid PRIMARY KEY,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id  text NOT NULL,
  concept_id   text NOT NULL,
  option_id    text NOT NULL DEFAULT '',
  response     text,
  correct      boolean NOT NULL,
  confidence   text NOT NULL CHECK (confidence IN ('guess', 'unsure', 'sure', 'unclear')),
  used_hint    boolean NOT NULL DEFAULT false,
  context      text NOT NULL CHECK (context IN ('diagnostic', 'practice')),
  at           timestamptz NOT NULL,
  p_before     double precision NOT NULL,
  p_after      double precision NOT NULL
);
CREATE INDEX attempts_user_at_idx ON attempts (user_id, at);
CREATE INDEX attempts_question_idx ON attempts (question_id);

CREATE TABLE learner_misconceptions (
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  misconception_id  text NOT NULL,
  status            text NOT NULL CHECK (status IN
    ('suspected', 'under_investigation', 'confirmed', 'addressed', 'resolved_provisionally', 'reappeared')),
  evidence          jsonb NOT NULL DEFAULT '[]',   -- attempt ids
  count             integer NOT NULL DEFAULT 0,
  correct_streak    integer NOT NULL DEFAULT 0,
  first_at          timestamptz NOT NULL,
  last_at           timestamptz NOT NULL,
  PRIMARY KEY (user_id, misconception_id)
);

CREATE TABLE classes (
  id             uuid PRIMARY KEY,
  name           text NOT NULL,
  code           text NOT NULL UNIQUE,
  instructor_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX classes_instructor_idx ON classes (instructor_id);

CREATE TABLE class_enrollments (
  class_id    uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);
CREATE INDEX class_enrollments_student_idx ON class_enrollments (student_id);

CREATE TABLE assignments (
  id          uuid PRIMARY KEY,
  class_id    uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  student_id  uuid REFERENCES users(id) ON DELETE CASCADE,   -- NULL = whole class
  concept_id  text NOT NULL,
  note        text NOT NULL DEFAULT '',
  created_by  uuid NOT NULL REFERENCES users(id),
  at          timestamptz NOT NULL
);
CREATE INDEX assignments_class_idx ON assignments (class_id);

CREATE TABLE explanations_shown (
  id          bigserial PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id  text NOT NULL,
  variant     text NOT NULL CHECK (variant IN ('simple', 'stepByStep', 'analogy')),
  at          timestamptz NOT NULL
);
CREATE INDEX explanations_user_idx ON explanations_shown (user_id, concept_id);

CREATE TABLE tutor_messages (
  id          uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  concept_id  text,
  question    text NOT NULL,
  answer      text NOT NULL,
  provider    text NOT NULL,
  at          timestamptz NOT NULL
);
CREATE INDEX tutor_user_idx ON tutor_messages (user_id, at);

CREATE TABLE audit_log (
  id        uuid PRIMARY KEY,
  actor_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  action    text NOT NULL,
  detail    text NOT NULL,
  at        timestamptz NOT NULL
);
CREATE INDEX audit_at_idx ON audit_log (at);
