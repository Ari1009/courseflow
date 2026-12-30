-- Runs before every build, so each line must be safe to run again.
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  color text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  folder_id uuid REFERENCES folders ON DELETE SET NULL,
  title text NOT NULL,
  audience_level text NOT NULL,
  duration text NOT NULL,
  instructions text,
  share_id uuid UNIQUE,
  roadmap jsonb,
  next_lessons jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses ON DELETE CASCADE,
  module_title text NOT NULL,
  module_order int NOT NULL,
  UNIQUE (course_id, module_order)
);
-- content, quiz and resources stay empty until the lesson is opened for the first time.
CREATE TABLE IF NOT EXISTS lessons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id uuid NOT NULL REFERENCES modules ON DELETE CASCADE,
  lesson_title text NOT NULL,
  lesson_order int NOT NULL,
  objectives text[] NOT NULL DEFAULT '{}',
  content text,
  quiz jsonb NOT NULL DEFAULT '[]',
  free_resources jsonb NOT NULL DEFAULT '[]',
  completed boolean NOT NULL DEFAULT false,
  UNIQUE (module_id, lesson_order)
);
CREATE TABLE IF NOT EXISTS quiz_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lesson_id uuid NOT NULL REFERENCES lessons ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses ON DELETE CASCADE,
  score int NOT NULL,
  total_questions int NOT NULL,
  wrong_questions text[] NOT NULL DEFAULT '{}',
  confidence_level int CHECK (confidence_level BETWEEN 1 AND 10),
  struggle_topics text[] NOT NULL DEFAULT '{}',
  understood_topics text[] NOT NULL DEFAULT '{}',
  notes text,
  feedback jsonb,
  completed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (score BETWEEN 0 AND total_questions)
);
CREATE TABLE IF NOT EXISTS tutor_chats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL REFERENCES courses ON DELETE CASCADE,
  message text NOT NULL,
  response text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Counts sign-ins, sign-ups and AI calls, so nobody can use them without end.
CREATE TABLE IF NOT EXISTS limits (
  key text PRIMARY KEY,
  used int NOT NULL,
  resets_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS folders_user ON folders (user_id);
CREATE INDEX IF NOT EXISTS courses_user ON courses (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS courses_folder ON courses (folder_id);
CREATE INDEX IF NOT EXISTS quiz_scores_course ON quiz_scores (course_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS quiz_scores_lesson ON quiz_scores (lesson_id);
CREATE INDEX IF NOT EXISTS tutor_chats_course ON tutor_chats (course_id, created_at);
