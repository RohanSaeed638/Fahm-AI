export type Role = "student" | "instructor" | "admin";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  salt: string;
  hash: string;
  createdAt: string;
  // Student onboarding profile
  profile?: {
    level: string;
    goal: string;
    priorKnowledge: string;
    minutesPerDay: number;
    language: string;
  };
}

export interface Session {
  token: string;
  userId: string;
  createdAt: string;
}

export interface Concept {
  id: string;
  name: string;
  topic: string;
  summary: string;
  prerequisites: string[];
  explanations: { simple: string; stepByStep: string; analogy: string };
  example: { title: string; code: string; walkthrough: string };
}

export interface QuestionOption {
  id: string;
  text: string;
  /** Distractor that maps to a known misconception */
  misconceptionId?: string;
}

export type QuestionKind = "mcq" | "short" | "numeric";

/** Rubric-style rule: a normalized response matching `match` (regex source) signals a misconception. */
export interface MisconceptionPattern {
  match: string;
  misconceptionId: string;
}

export interface Question {
  id: string;
  kind: QuestionKind;
  conceptId: string;
  difficulty: 1 | 2 | 3;
  prompt: string;
  code?: string;
  /** mcq only */
  options: QuestionOption[];
  correctId: string;
  /** short: accepted normalized answers. numeric: answer + tolerance. */
  accepted?: string[];
  numeric?: { answer: number; tolerance: number };
  /** short/numeric: patterns mapping specific wrong answers to misconceptions */
  patterns?: MisconceptionPattern[];
  /** human-readable correct answer shown in feedback */
  answerText: string;
  /** Where the item came from. AI-generated items are always saved as drafts for human review. */
  source?: "human" | "ai";
  explanation: string;
  hint: string;
}

export interface Misconception {
  id: string;
  conceptId: string;
  name: string;
  description: string;
  intervention: string;
}

export type Confidence = "guess" | "unsure" | "sure" | "unclear";

export interface Attempt {
  id: string;
  userId: string;
  questionId: string;
  conceptId: string;
  /** option id (mcq) */
  optionId: string;
  /** free-text / numeric response, or the option id for mcq */
  response?: string;
  correct: boolean;
  confidence: Confidence;
  usedHint: boolean;
  context: "diagnostic" | "practice";
  at: string;
  /** mastery estimate before/after – keeps estimates traceable to evidence */
  pBefore: number;
  pAfter: number;
}

export interface ConceptState {
  userId: string;
  conceptId: string;
  p: number;
  attempts: number;
  correct: number;
  incorrect: number;
  lastAt: string;
  lastMasteredAt?: string;
}

export type MisconceptionStatus =
  | "suspected"
  | "under_investigation"
  | "confirmed"
  | "addressed"
  | "resolved_provisionally"
  | "reappeared";

export interface LearnerMisconception {
  userId: string;
  misconceptionId: string;
  status: MisconceptionStatus;
  evidence: string[]; // attempt ids
  count: number;
  correctStreak: number;
  firstAt: string;
  lastAt: string;
}

export interface ClassRoom {
  id: string;
  name: string;
  code: string;
  instructorId: string;
  studentIds: string[];
  createdAt: string;
}

export interface Assignment {
  id: string;
  classId: string;
  studentId?: string; // undefined = whole class
  conceptId: string;
  note: string;
  createdBy: string;
  at: string;
}

export interface ExplanationShown {
  userId: string;
  conceptId: string;
  variant: "simple" | "stepByStep" | "analogy";
  at: string;
}

export interface TutorMessage {
  id: string;
  userId: string;
  conceptId?: string;
  question: string;
  answer: string;
  provider: string;
  at: string;
}

export interface AuditEntry {
  id: string;
  actorId: string;
  action: string;
  detail: string;
  at: string;
}

export type AuthoredStatus = "draft" | "published" | "retired";

/** An instructor-authored question, scoped to one class. Only validated questions can be published. */
export interface AuthoredQuestion {
  id: string;
  classId: string;
  authorId: string;
  status: AuthoredStatus;
  question: Question;
  createdAt: string;
  updatedAt: string;
}

export interface DB {
  users: User[];
  sessions: Session[];
  conceptStates: ConceptState[];
  attempts: Attempt[];
  misconceptions: LearnerMisconception[];
  classes: ClassRoom[];
  assignments: Assignment[];
  explanationsShown: ExplanationShown[];
  tutorMessages: TutorMessage[];
  audit: AuditEntry[];
  /** Instructor-authored questions visible to this view (students: published only, from their classes). */
  authored: AuthoredQuestion[];
}
