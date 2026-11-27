import { database, type Queryable } from "./db";
import { uid, now } from "./ids";
import type {
  AuthoredQuestion, AuthoredStatus, Question, Assignment, Attempt, ClassRoom, ConceptState, DB, ExplanationShown, LearnerMisconception, Role,
  TutorMessage, User,
} from "./types";

export { uid, now };

/*
 * Postgres-backed repository.
 *
 * The learning engine is pure: it works on an in-memory `DB`-shaped object. Instead of loading the
 * whole database, every request loads only the rows it is authorised to see (one learner, or one
 * instructor's class), runs the engine, and persists what changed. Appends go in as INSERTs;
 * mutable learner state is upserted; per-learner writes are serialised with a row lock.
 */

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const iso = (d: unknown): string => new Date(d as string | Date).toISOString();
const isoOpt = (d: unknown): string | undefined => (d == null ? undefined : iso(d));

const emptyDB = (): DB => ({
  users: [], sessions: [], conceptStates: [], attempts: [], misconceptions: [],
  classes: [], assignments: [], explanationsShown: [], tutorMessages: [], audit: [], authored: [],
});

/* ---------- row mappers ---------- */

const toUser = (r: Row): User => ({
  id: r.id, email: r.email, name: r.name, role: r.role, salt: r.salt, hash: r.hash,
  createdAt: iso(r.created_at), profile: r.profile ?? undefined,
});
const toState = (r: Row): ConceptState => ({
  userId: r.user_id, conceptId: r.concept_id, p: Number(r.p), attempts: r.attempts, correct: r.correct,
  incorrect: r.incorrect, lastAt: iso(r.last_at), lastMasteredAt: isoOpt(r.last_mastered_at),
});
const toAttempt = (r: Row): Attempt => ({
  id: r.id, userId: r.user_id, questionId: r.question_id, conceptId: r.concept_id, optionId: r.option_id,
  response: r.response ?? undefined, correct: r.correct, confidence: r.confidence, usedHint: r.used_hint,
  context: r.context, at: iso(r.at), pBefore: Number(r.p_before), pAfter: Number(r.p_after),
});
const toMisconception = (r: Row): LearnerMisconception => ({
  userId: r.user_id, misconceptionId: r.misconception_id, status: r.status,
  evidence: Array.isArray(r.evidence) ? r.evidence : JSON.parse(r.evidence ?? "[]"),
  count: r.count, correctStreak: r.correct_streak, firstAt: iso(r.first_at), lastAt: iso(r.last_at),
});
const toExplanation = (r: Row): ExplanationShown => ({ userId: r.user_id, conceptId: r.concept_id, variant: r.variant, at: iso(r.at) });
const toTutor = (r: Row): TutorMessage => ({
  id: r.id, userId: r.user_id, conceptId: r.concept_id ?? undefined, question: r.question, answer: r.answer,
  provider: r.provider, at: iso(r.at),
});
const toAssignment = (r: Row): Assignment => ({
  id: r.id, classId: r.class_id, studentId: r.student_id ?? undefined, conceptId: r.concept_id, note: r.note,
  createdBy: r.created_by, at: iso(r.at),
});

const toAuthored = (r: Row): AuthoredQuestion => ({
  id: r.id, classId: r.class_id, authorId: r.author_id, status: r.status,
  question: (typeof r.body === "string" ? JSON.parse(r.body) : r.body) as Question,
  createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
});

/* ---------- users & sessions ---------- */

export async function findUserByEmail(email: string): Promise<User | null> {
  const { rows } = await database().query<Row>("SELECT * FROM users WHERE email = $1", [email.trim().toLowerCase()]);
  return rows[0] ? toUser(rows[0]) : null;
}

export async function findUserById(id: string): Promise<User | null> {
  const { rows } = await database().query<Row>("SELECT * FROM users WHERE id = $1", [id]);
  return rows[0] ? toUser(rows[0]) : null;
}

/** Returns null when the email is already registered. */
export async function insertUser(u: User): Promise<User | null> {
  const { rows } = await database().query<Row>(
    `INSERT INTO users (id, email, name, role, salt, hash, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (email) DO NOTHING RETURNING *`,
    [u.id, u.email, u.name, u.role, u.salt, u.hash, u.createdAt],
  );
  return rows[0] ? toUser(rows[0]) : null;
}

export async function setUserProfile(userId: string, profile: NonNullable<User["profile"]>) {
  await database().query("UPDATE users SET profile = $2 WHERE id = $1", [userId, JSON.stringify(profile)]);
}

export async function setUserRole(email: string, role: Role): Promise<boolean> {
  const { rows } = await database().query("UPDATE users SET role = $2 WHERE email = $1 RETURNING id", [email.trim().toLowerCase(), role]);
  return rows.length > 0;
}

export async function insertSession(token: string, userId: string) {
  await database().query("INSERT INTO sessions (token, user_id, created_at) VALUES ($1,$2,$3)", [token, userId, now()]);
}

export async function deleteSession(token: string) {
  await database().query("DELETE FROM sessions WHERE token = $1", [token]);
}

export async function userBySession(token: string): Promise<User | null> {
  const { rows } = await database().query<Row>(
    "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1 AND s.created_at > now() - interval '14 days'",
    [token],
  );
  return rows[0] ? toUser(rows[0]) : null;
}

/* ---------- scoped loaders ----------
 * Each loader is a SINGLE round-trip that returns the whole slice as JSON. Round-trip count matters:
 * with the database in another region every extra query costs hundreds of milliseconds. */

const CLASS_JSON = `jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code, 'instructor_id', c.instructor_id, 'created_at', c.created_at,
    'student_ids', (SELECT COALESCE(jsonb_agg(e.student_id ORDER BY e.joined_at), '[]'::jsonb) FROM class_enrollments e WHERE e.class_id = c.id))`;

const toClass = (r: Row): ClassRoom => ({
  id: r.id, name: r.name, code: r.code, instructorId: r.instructor_id, createdAt: iso(r.created_at), studentIds: r.student_ids as string[],
});

const SLICE_SQL = `
  SELECT
    (SELECT to_jsonb(u) FROM users u WHERE u.id = $1) AS "user",
    COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM concept_states s WHERE s.user_id = $1), '[]'::jsonb) AS states,
    COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.seq) FROM attempts a WHERE a.user_id = $1), '[]'::jsonb) AS attempts,
    COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM learner_misconceptions m WHERE m.user_id = $1), '[]'::jsonb) AS misconceptions,
    COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM explanations_shown x WHERE x.user_id = $1), '[]'::jsonb) AS explanations,
    COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.at) FROM (SELECT * FROM tutor_messages WHERE user_id = $1 ORDER BY at DESC LIMIT 20) t), '[]'::jsonb) AS tutor,
    COALESCE((SELECT jsonb_agg(${CLASS_JSON} ORDER BY c.created_at) FROM classes c
              WHERE c.id IN (SELECT class_id FROM class_enrollments WHERE student_id = $1)), '[]'::jsonb) AS classes,
    COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.at) FROM assignments a
              WHERE a.class_id IN (SELECT class_id FROM class_enrollments WHERE student_id = $1)
                AND (a.student_id IS NULL OR a.student_id = $1)), '[]'::jsonb) AS assignments,
    COALESCE((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.created_at) FROM authored_questions q
              WHERE q.status IN ('published', 'retired')
                AND q.class_id IN (SELECT class_id FROM class_enrollments WHERE student_id = $1)), '[]'::jsonb) AS authored`;

async function loadSlice(q: Queryable, userId: string): Promise<DB> {
  const { rows } = await q.query<Row>(SLICE_SQL, [userId]);
  const r = rows[0];
  const db = emptyDB();
  if (!r?.user) return db;
  db.users = [toUser(r.user)];
  db.conceptStates = r.states.map(toState);
  db.attempts = r.attempts.map(toAttempt);
  db.misconceptions = r.misconceptions.map(toMisconception);
  db.explanationsShown = r.explanations.map(toExplanation);
  db.tutorMessages = r.tutor.map(toTutor);
  db.classes = r.classes.map(toClass);
  db.assignments = r.assignments.map(toAssignment);
  db.authored = r.authored.map(toAuthored);
  return db;
}

/** Everything one learner is allowed to see about themselves. */
export async function loadStudentDB(userId: string): Promise<DB> {
  return loadSlice(database(), userId);
}

/** One class, only if it belongs to this instructor. Returns null otherwise (callers 404). */
export async function loadClassDB(classId: string, instructorId: string): Promise<DB | null> {
  const { rows } = await database().query<Row>(
    `WITH cls AS (SELECT c.* FROM classes c WHERE c.id = $1 AND c.instructor_id = $2),
          ids AS (SELECT student_id FROM class_enrollments WHERE class_id = $1)
     SELECT
       (SELECT ${CLASS_JSON} FROM cls c) AS class,
       COALESCE((SELECT jsonb_agg(to_jsonb(u)) FROM users u WHERE u.id IN (SELECT student_id FROM ids)), '[]'::jsonb) AS users,
       COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.at) FROM assignments a WHERE a.class_id = $1), '[]'::jsonb) AS assignments,
       COALESCE((SELECT jsonb_agg(to_jsonb(s)) FROM concept_states s WHERE s.user_id IN (SELECT student_id FROM ids)), '[]'::jsonb) AS states,
       COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.seq) FROM attempts a WHERE a.user_id IN (SELECT student_id FROM ids)), '[]'::jsonb) AS attempts,
       COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM learner_misconceptions m WHERE m.user_id IN (SELECT student_id FROM ids)), '[]'::jsonb) AS misconceptions,
       COALESCE((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM explanations_shown x WHERE x.user_id IN (SELECT student_id FROM ids)), '[]'::jsonb) AS explanations,
       COALESCE((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.created_at) FROM authored_questions q WHERE q.class_id = $1), '[]'::jsonb) AS authored
     WHERE EXISTS (SELECT 1 FROM cls)`,
    [classId, instructorId],
  );
  const r = rows[0];
  if (!r?.class) return null;
  const db = emptyDB();
  db.classes = [toClass(r.class)];
  db.users = r.users.map(toUser);
  db.assignments = r.assignments.map(toAssignment);
  db.conceptStates = r.states.map(toState);
  db.attempts = r.attempts.map(toAttempt);
  db.misconceptions = r.misconceptions.map(toMisconception);
  db.explanationsShown = r.explanations.map(toExplanation);
  db.authored = r.authored.map(toAuthored);
  return db;
}

export async function classesForInstructor(instructorId: string) {
  const { rows } = await database().query<Row>(
    `SELECT c.id, c.name, c.code, count(e.student_id)::int AS students
     FROM classes c LEFT JOIN class_enrollments e ON e.class_id = c.id
     WHERE c.instructor_id = $1 GROUP BY c.id ORDER BY c.created_at`,
    [instructorId],
  );
  return rows.map((r) => ({ id: r.id as string, name: r.name as string, code: r.code as string, students: Number(r.students) }));
}

/* ---------- learner mutations (engine runs between load and persist) ---------- */

/**
 * Takes a per-learner row lock, loads the slice (1 query), runs `fn` (which may mutate the DB object in
 * place, as the engine does), then persists only what changed: appended evidence, and mutable learner
 * state that differs from what was loaded — one batched statement per table.
 */
export async function mutateStudent<T>(userId: string, fn: (db: DB) => T): Promise<T> {
  return database().tx(async (q) => {
    await q.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId]); // serialise writes; slice below sees post-lock data
    const db = await loadSlice(q, userId);
    const before = {
      attempts: db.attempts.length, expl: db.explanationsShown.length, tutor: db.tutorMessages.length, audit: db.audit.length,
      states: new Map(db.conceptStates.map((s) => [s.conceptId, JSON.stringify(s)] as const)),
      mis: new Map(db.misconceptions.map((m) => [m.misconceptionId, JSON.stringify(m)] as const)),
    };
    const result = fn(db);
    await persistSlice(q, db, before);
    return result;
  });
}

type Before = { attempts: number; expl: number; tutor: number; audit: number; states: Map<string, string>; mis: Map<string, string> };

/** Batched write: one statement per table via jsonb_to_recordset. */
async function persistSlice(q: Queryable, db: DB, before: Before) {
  const states = db.conceptStates.filter((s) => before.states.get(s.conceptId) !== JSON.stringify(s));
  if (states.length) {
    await q.query(
      `INSERT INTO concept_states (user_id, concept_id, p, attempts, correct, incorrect, last_at, last_mastered_at)
       SELECT user_id, concept_id, p, attempts, correct, incorrect, last_at, last_mastered_at
       FROM jsonb_to_recordset($1::jsonb) AS x(user_id uuid, concept_id text, p float8, attempts int, correct int, incorrect int, last_at timestamptz, last_mastered_at timestamptz)
       ON CONFLICT (user_id, concept_id) DO UPDATE SET p = EXCLUDED.p, attempts = EXCLUDED.attempts, correct = EXCLUDED.correct,
         incorrect = EXCLUDED.incorrect, last_at = EXCLUDED.last_at, last_mastered_at = EXCLUDED.last_mastered_at`,
      [JSON.stringify(states.map((s) => ({ user_id: s.userId, concept_id: s.conceptId, p: s.p, attempts: s.attempts, correct: s.correct, incorrect: s.incorrect, last_at: s.lastAt, last_mastered_at: s.lastMasteredAt ?? null })))],
    );
  }
  const mis = db.misconceptions.filter((m) => before.mis.get(m.misconceptionId) !== JSON.stringify(m));
  if (mis.length) {
    await q.query(
      `INSERT INTO learner_misconceptions (user_id, misconception_id, status, evidence, count, correct_streak, first_at, last_at)
       SELECT user_id, misconception_id, status, evidence, count, correct_streak, first_at, last_at
       FROM jsonb_to_recordset($1::jsonb) AS x(user_id uuid, misconception_id text, status text, evidence jsonb, count int, correct_streak int, first_at timestamptz, last_at timestamptz)
       ON CONFLICT (user_id, misconception_id) DO UPDATE SET status = EXCLUDED.status, evidence = EXCLUDED.evidence,
         count = EXCLUDED.count, correct_streak = EXCLUDED.correct_streak, last_at = EXCLUDED.last_at`,
      [JSON.stringify(mis.map((m) => ({ user_id: m.userId, misconception_id: m.misconceptionId, status: m.status, evidence: m.evidence, count: m.count, correct_streak: m.correctStreak, first_at: m.firstAt, last_at: m.lastAt })))],
    );
  }
  const attempts = db.attempts.slice(before.attempts);
  if (attempts.length) {
    await q.query(
      `INSERT INTO attempts (id, user_id, question_id, concept_id, option_id, response, correct, confidence, used_hint, context, at, p_before, p_after)
       SELECT id, user_id, question_id, concept_id, option_id, response, correct, confidence, used_hint, context, at, p_before, p_after
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, user_id uuid, question_id text, concept_id text, option_id text, response text, correct boolean, confidence text, used_hint boolean, context text, at timestamptz, p_before float8, p_after float8)`,
      [JSON.stringify(attempts.map((a) => ({ id: a.id, user_id: a.userId, question_id: a.questionId, concept_id: a.conceptId, option_id: a.optionId, response: a.response ?? null, correct: a.correct, confidence: a.confidence, used_hint: a.usedHint, context: a.context, at: a.at, p_before: a.pBefore, p_after: a.pAfter })))],
    );
  }
  const expl = db.explanationsShown.slice(before.expl);
  if (expl.length) {
    await q.query(
      `INSERT INTO explanations_shown (user_id, concept_id, variant, at)
       SELECT user_id, concept_id, variant, at FROM jsonb_to_recordset($1::jsonb) AS x(user_id uuid, concept_id text, variant text, at timestamptz)`,
      [JSON.stringify(expl.map((e) => ({ user_id: e.userId, concept_id: e.conceptId, variant: e.variant, at: e.at })))],
    );
  }
  const tutor = db.tutorMessages.slice(before.tutor);
  if (tutor.length) {
    await q.query(
      `INSERT INTO tutor_messages (id, user_id, concept_id, question, answer, provider, at)
       SELECT id, user_id, concept_id, question, answer, provider, at
       FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, user_id uuid, concept_id text, question text, answer text, provider text, at timestamptz)`,
      [JSON.stringify(tutor.map((t) => ({ id: t.id, user_id: t.userId, concept_id: t.conceptId ?? null, question: t.question, answer: t.answer, provider: t.provider, at: t.at })))],
    );
  }
  const audit = db.audit.slice(before.audit);
  if (audit.length) {
    await q.query(
      `INSERT INTO audit_log (id, actor_id, action, detail, at)
       SELECT id, actor_id, action, detail, at FROM jsonb_to_recordset($1::jsonb) AS x(id uuid, actor_id uuid, action text, detail text, at timestamptz)`,
      [JSON.stringify(audit.map((a) => ({ id: a.id, actor_id: a.actorId, action: a.action, detail: a.detail, at: a.at })))],
    );
  }
}

/* ---------- classes, assignments, audit ---------- */

export async function addAudit(actorId: string, action: string, detail: string, q: Queryable = database()) {
  await q.query("INSERT INTO audit_log (id, actor_id, action, detail, at) VALUES ($1,$2,$3,$4,$5)", [uid(), actorId, action, detail, now()]);
}

export async function createClass(instructorId: string, name: string): Promise<string> {
  return database().tx(async (q) => {
    const id = uid();
    for (let attempt = 0; ; attempt++) {
      const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
      const r = await q.query("INSERT INTO classes (id, name, code, instructor_id, created_at) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (code) DO NOTHING RETURNING id", [id, name, code, instructorId, now()]);
      if (r.rows.length) break;
      if (attempt > 5) throw new Error("Could not allocate a class code");
    }
    await addAudit(instructorId, "class_created", name, q);
    return id;
  });
}

export async function joinClassByCode(userId: string, code: string): Promise<string> {
  const { rows } = await database().query<Row>("SELECT id, name FROM classes WHERE code = $1", [code]);
  if (!rows[0]) return "Class code not found.";
  await database().query("INSERT INTO class_enrollments (class_id, student_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [rows[0].id, userId]);
  return `Joined ${rows[0].name}.`;
}

/** Authorised in SQL: the class must belong to the instructor and a target student must be enrolled. */
export async function createAssignment(
  instructorId: string,
  a: { classId: string; conceptId: string; studentId?: string; note: string },
): Promise<boolean> {
  return database().tx(async (q) => {
    const c = await q.query<Row>("SELECT id, name FROM classes WHERE id = $1 AND instructor_id = $2", [a.classId, instructorId]);
    if (!c.rows[0]) return false;
    if (a.studentId) {
      const e = await q.query("SELECT 1 FROM class_enrollments WHERE class_id = $1 AND student_id = $2", [a.classId, a.studentId]);
      if (!e.rows.length) return false;
    }
    await q.query(
      "INSERT INTO assignments (id, class_id, student_id, concept_id, note, created_by, at) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [uid(), a.classId, a.studentId ?? null, a.conceptId, a.note, instructorId, now()],
    );
    await addAudit(instructorId, "practice_assigned", `${a.conceptId} → ${a.studentId ?? "class " + c.rows[0].name}`, q);
    return true;
  });
}

/* ---------- authored questions ---------- */

/** Ownership is enforced in SQL: the class must belong to the instructor. Returns the new id, or null if not allowed. */
export async function saveAuthoredQuestion(instructorId: string, classId: string, question: Question, status: AuthoredStatus): Promise<string | null> {
  const id = `c-${uid()}`;
  const body = { ...question, id };
  return database().tx(async (q) => {
    const r = await q.query<Row>(
      `INSERT INTO authored_questions (id, class_id, author_id, concept_id, status, body)
       SELECT $1, $2, $3, $4, $5, $6::jsonb WHERE EXISTS (SELECT 1 FROM classes WHERE id = $2 AND instructor_id = $3)
       RETURNING id`,
      [id, classId, instructorId, question.conceptId, status, JSON.stringify(body)],
    );
    if (!r.rows.length) return null;
    await addAudit(instructorId, status === "published" ? "question_published" : "question_drafted", `${id} (${question.conceptId})`, q);
    return id;
  });
}

/** Questions are immutable once saved (attempts reference them); only their status changes. */
export async function setAuthoredStatus(instructorId: string, id: string, status: AuthoredStatus): Promise<boolean> {
  return database().tx(async (q) => {
    const r = await q.query(
      `UPDATE authored_questions a SET status = $3, updated_at = now()
       WHERE a.id = $1 AND EXISTS (SELECT 1 FROM classes c WHERE c.id = a.class_id AND c.instructor_id = $2) RETURNING a.id`,
      [id, instructorId, status],
    );
    if (!r.rows.length) return false;
    await addAudit(instructorId, `question_${status}`, id, q);
    return true;
  });
}

/** Only drafts can be deleted — published questions are referenced by learners' evidence. */
export async function deleteAuthoredDraft(instructorId: string, id: string): Promise<boolean> {
  const r = await database().query(
    `DELETE FROM authored_questions a WHERE a.id = $1 AND a.status = 'draft'
     AND EXISTS (SELECT 1 FROM classes c WHERE c.id = a.class_id AND c.instructor_id = $2) RETURNING a.id`,
    [id, instructorId],
  );
  return r.rows.length > 0;
}

/* ---------- admin ---------- */

export async function adminOverview() {
  const q = database();
  const [counts, flagged, users, audit] = await Promise.all([
    q.query<Row>(
      `SELECT
         (SELECT count(*) FROM users WHERE role = 'student') AS students,
         (SELECT count(*) FROM users WHERE role = 'instructor') AS instructors,
         (SELECT count(*) FROM classes) AS classes,
         (SELECT count(*) FROM attempts) AS attempts,
         (SELECT count(*) FROM tutor_messages) AS tutor,
         (SELECT count(*) FROM attempts WHERE confidence = 'unclear') AS unclear`,
    ),
    q.query<Row>("SELECT question_id, count(*) AS n FROM attempts WHERE confidence = 'unclear' GROUP BY question_id ORDER BY n DESC LIMIT 5"),
    q.query<Row>("SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 500"),
    q.query<Row>("SELECT a.id, a.action, a.detail, a.at, u.name AS actor FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id ORDER BY a.at DESC LIMIT 25"),
  ]);
  const c = counts.rows[0];
  return {
    counts: Object.fromEntries(Object.entries(c).map(([k, v]) => [k, Number(v)])) as Record<string, number>,
    flagged: flagged.rows.map((r) => [r.question_id as string, Number(r.n)] as const),
    users: users.rows.map((r) => ({ id: r.id as string, name: r.name as string, email: r.email as string, role: r.role as string, createdAt: iso(r.created_at) })),
    audit: audit.rows.map((r) => ({ id: r.id as string, action: r.action as string, detail: r.detail as string, at: iso(r.at), actor: (r.actor as string) ?? "unknown" })),
  };
}

/** How many times `actorId` did `action` in the last `withinMinutes` (used for per-user rate limits). */
export async function countAudit(actorId: string, action: string, withinMinutes: number): Promise<number> {
  const r = await database().query<Row>(
    "SELECT count(*)::int AS n FROM audit_log WHERE actor_id = $1 AND action = $2 AND at > now() - make_interval(mins => $3)",
    [actorId, action, withinMinutes],
  );
  return Number(r.rows[0]?.n ?? 0);
}
