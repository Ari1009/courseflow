import { z } from 'zod';
import { askJson, chat } from './ai.js';
import { signIn, signOut, signUp, whoIs } from './auth.js';
import { one, Oops, rows, transaction, type Row } from './db.js';

const text = (most: number) => z.string().trim().min(1).max(most);
const topics = z.array(text(80)).max(20).default([]);

const level = z.string().trim().toLowerCase().pipe(z.enum(['beginner', 'intermediate', 'advanced']));
// Enough lessons for the time asked, and few enough for one free AI answer.
const sizes: Record<string, [modules: number, lessons: number]> = { '1-2 hours': [3, 2], '3-5 hours': [4, 3], '6-10 hours': [5, 4], '10+ hours': [6, 4] };
const newCourse = z.object({
  title: text(150), audience_level: level,
  duration: z.enum(['1-2 hours', '3-5 hours', '6-10 hours', '10+ hours']),
  instructions: z.string().trim().max(1000).optional(),
  folder_id: z.string().uuid().nullish(),
});

const outlineShape = z.object({
  modules: z.array(z.object({
    module_title: text(200),
    lessons: z.array(z.object({ lesson_title: text(200), objectives: z.array(text(300)).min(1).max(6) })).min(1).max(8),
  })).min(2).max(10),
});
const lessonShape = z.object({
  content: z.string().trim().min(400),
  quiz: z.array(z.object({ question: text(500), options: z.array(text(300)).length(4), answer: text(300) })).min(2).max(6),
  resources: z.array(z.object({ title: text(200), kind: z.enum(['video', 'article']).catch('article') })).min(1).max(4),
}).superRefine((l, ctx) => {
  for (const q of l.quiz) if (!q.options.includes(q.answer) || new Set(q.options).size !== 4) ctx.addIssue({ code: 'custom', message: 'the answer must be one of four different options' });
});
const feedbackShape = z.object({ summary: text(600), focus: z.array(text(200)).max(4), steps: z.array(text(300)).min(1).max(4) });

const LANGUAGE = 'Write in the language the learner used for the course title and request, which is usually English. This also holds for a course that teaches another language: explain in the learner\'s language, and use the other one only for its words and example sentences, each with a translation and a simple respelling instead of phonetic symbols.';
const nextShape = z.object({ lessons: z.array(z.object({ title: text(150), description: text(400), difficulty: level, category: text(60) })).min(3).max(6) });
const roadmapShape = z.object({
  projects: z.array(z.object({ title: text(150), difficulty: level, duration: text(40), description: text(500), tasks: z.array(text(250)).min(3).max(7) })).min(2).max(4),
  careers: z.array(z.object({ title: text(100), kind: z.enum(['Job', 'Internship', 'Freelance']).catch('Job'), description: text(400), needs: z.array(text(200)).min(1).max(5) })).min(2).max(4),
});

/** Searches always work. Web addresses written by an AI often don't exist. */
const searchLink = (title: string, kind: string) => {
  const q = encodeURIComponent(title);
  return kind === 'video' ? `https://www.youtube.com/results?search_query=${q}` : `https://www.google.com/search?q=${q}`;
};
const careerLink = (title: string, kind: string) => {
  const q = encodeURIComponent(kind === 'Internship' && !/intern/i.test(title) ? `${title} internship` : title);
  return kind === 'Freelance' ? `https://www.upwork.com/nx/search/jobs/?q=${q}` : `https://www.linkedin.com/jobs/search/?keywords=${q}`;
};

const TREE = `
  SELECT c.id, c.title, c.audience_level, c.duration, c.instructions, c.folder_id, c.share_id, c.created_at,
    (SELECT coalesce(json_agg(json_build_object('id', m.id, 'module_title', m.module_title, 'lessons',
      (SELECT coalesce(json_agg(json_build_object('id', l.id, 'lesson_title', l.lesson_title, 'objectives', l.objectives, 'content', l.content,
         'quiz', l.quiz, 'free_resources', l.free_resources, 'completed', l.completed) ORDER BY l.lesson_order), '[]') FROM lessons l WHERE l.module_id = m.id)
    ) ORDER BY m.module_order), '[]') FROM modules m WHERE m.course_id = c.id) AS modules
  FROM courses c`;
const missing = () => new Oops(404, 'That could not be found.');

/** Every one of these checks the owner, so nobody can open another person's course by guessing an address. */
const myCourse = async (user: Row, id: string) => {
  const c = await one('SELECT * FROM courses WHERE id = $1 AND user_id = $2', [id, user.id]);
  if (!c) throw missing();
  return c;
};
const myLesson = async (user: Row, id: string) => {
  const l = await one(`SELECT l.*, m.module_title, m.course_id, c.title, c.audience_level, c.duration, c.instructions
    FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id WHERE l.id = $1 AND c.user_id = $2`, [id, user.id]);
  if (!l) throw missing();
  return l;
};
const myFolder = async (user: Row, id: string | null | undefined) => {
  if (id && !(await one('SELECT 1 FROM folders WHERE id = $1 AND user_id = $2', [id, user.id]))) throw missing();
};
/** How the learner has done so far, in words the AI can use. */
const history = async (courseId: string, first?: string) => {
  const scores = await rows(`SELECT q.score, q.total_questions, q.wrong_questions, q.confidence_level, q.struggle_topics, q.understood_topics, q.notes, l.lesson_title
    FROM quiz_scores q JOIN lessons l ON l.id = q.lesson_id WHERE q.course_id = $1 ORDER BY q.id = $2 DESC, q.completed_at DESC LIMIT 4`, [courseId, first ?? null]);
  return scores.map((s) => [`"${s.lesson_title}": ${s.score} of ${s.total_questions} right`,
    s.confidence_level && `felt ${s.confidence_level}/10 sure`,
    s.wrong_questions.length && `got wrong: ${s.wrong_questions.join(' | ')}`,
    s.struggle_topics.length && `finds hard: ${s.struggle_topics.join(', ')}`,
    s.understood_topics.length && `already knows: ${s.understood_topics.join(', ')}`,
    s.notes && `wrote: ${s.notes.replace(/\s+/g, ' ')}`].filter(Boolean).join('; ')).join('\n').slice(0, 3000);
};
const outlineOf = async (courseId: string) => (await rows(`SELECT m.module_title || ': ' || string_agg(l.lesson_title, ', ' ORDER BY l.lesson_order) AS line
  FROM modules m JOIN lessons l ON l.module_id = m.id WHERE m.course_id = $1 GROUP BY m.id ORDER BY m.module_order`, [courseId])).map((r) => r.line).join('\n');

type Ctx = { user: Row; id: string; body: any };
const routes: Record<string, (ctx: Ctx) => Promise<unknown>> = {
  'GET folders': ({ user }) => rows('SELECT id, name, color, created_at FROM folders WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
  'POST folders': ({ user, body }) => {
    const f = z.object({ name: text(80), color: z.string().regex(/^#[0-9a-f]{6}$/i) }).parse(body);
    return one('INSERT INTO folders (user_id, name, color) VALUES ($1, $2, $3) RETURNING id, name, color, created_at', [user.id, f.name, f.color]);
  },
  'DELETE folders/:id': async ({ user, id }) => {
    if (!(await one('DELETE FROM folders WHERE id = $1 AND user_id = $2 RETURNING id', [id, user.id]))) throw missing();
  },

  'GET courses': ({ user }) => rows(`${TREE} WHERE c.user_id = $1 ORDER BY c.created_at DESC`, [user.id]),
  'POST courses': async ({ user, body }) => {
    const c = newCourse.parse(body);
    await myFolder(user, c.folder_id);
    const [modules, lessons] = sizes[c.duration];
    const plan = await askJson(user.id, outlineShape,
      `You plan short online courses. Start from what the learner knows and build up, one idea at a time. Lesson titles are specific, never "Introduction" alone. ${LANGUAGE}
Shape: {"modules":[{"module_title":"","lessons":[{"lesson_title":"","objectives":["","",""]}]}]}`,
      `Course: ${c.title}\nLevel: ${c.audience_level}\nTime: ${c.duration}\nMake exactly ${modules} modules with ${lessons} lessons each, and 3 short objectives per lesson.${c.instructions ? `\nThe learner asked: ${c.instructions}` : ''}`, 4000);
    const id = await transaction(async (q) => {
      const [course] = await q('INSERT INTO courses (user_id, folder_id, title, audience_level, duration, instructions) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id', [user.id, c.folder_id ?? null, c.title, c.audience_level, c.duration, c.instructions || null]);
      for (const [i, m] of plan.modules.entries()) {
        const [mod] = await q('INSERT INTO modules (course_id, module_title, module_order) VALUES ($1, $2, $3) RETURNING id', [course.id, m.module_title, i + 1]);
        for (const [j, l] of m.lessons.entries()) await q('INSERT INTO lessons (module_id, lesson_title, lesson_order, objectives) VALUES ($1, $2, $3, $4)', [mod.id, l.lesson_title, j + 1, l.objectives]);
      }
      return course.id;
    });
    return one(`${TREE} WHERE c.id = $1`, [id]);
  },
  'PATCH courses/:id': async ({ user, id, body }) => {
    const { folder_id } = z.object({ folder_id: z.string().uuid().nullable() }).parse(body);
    await myCourse(user, id);
    await myFolder(user, folder_id);
    await rows('UPDATE courses SET folder_id = $2 WHERE id = $1', [id, folder_id]);
  },
  'DELETE courses/:id': async ({ user, id }) => { await myCourse(user, id); await rows('DELETE FROM courses WHERE id = $1', [id]); },
  'POST courses/:id/share': async ({ user, id, body }) => {
    const { on } = z.object({ on: z.boolean() }).parse(body);
    await myCourse(user, id);
    return one(`UPDATE courses SET share_id = ${on ? 'coalesce(share_id, gen_random_uuid())' : 'NULL'} WHERE id = $1 RETURNING share_id`, [id]);
  },

  'POST lessons/:id/write': async ({ user, id }) => {
    const l = await myLesson(user, id);
    if (!l.content) {
      const past = await history(l.course_id);
      const made = await askJson(user.id, lessonShape,
        `You write one lesson of an online course. Be correct, clear and concrete. Use short sentences, everyday words and a worked example. ${LANGUAGE}
"content" is Markdown, 450 to 650 words, with ## headings, and code blocks if the subject is code. Don't repeat the lesson title. End with a small exercise.
"quiz" has exactly 4 questions that can be answered from the lesson. Each has 4 different options, one of them right, and "answer" repeats that option word for word. Put the right one in a different place each time.
"resources" has 3 things worth searching for: exact names of well-known videos, documents or books.
Shape: {"content":"","quiz":[{"question":"","options":["","","",""],"answer":""}],"resources":[{"title":"","kind":"video or article"}]}`,
        `Course: ${l.title} (${l.audience_level})\nThe whole course:\n${await outlineOf(l.course_id)}\n\nWrite this lesson: ${l.lesson_title}\nIt must teach: ${l.objectives.join('; ')}${l.instructions ? `\nThe learner asked: ${l.instructions}` : ''}${past ? `\n\nHow the learner did so far. Explain again, in a new way, anything they found hard that this lesson needs. Go faster over what they know:\n${past}` : ''}`, 3800);
      // If two tabs opened the same lesson, the first one saved is kept.
      await rows('UPDATE lessons SET content = $2, quiz = $3, free_resources = $4 WHERE id = $1 AND content IS NULL', [id, made.content,
        JSON.stringify(made.quiz), JSON.stringify(made.resources.map((r) => ({ title: r.title, kind: r.kind, url: searchLink(r.title, r.kind) })))]);
    }
    return one('SELECT id, lesson_title, objectives, content, quiz, free_resources, completed FROM lessons WHERE id = $1', [id]);
  },
  'PATCH lessons/:id': async ({ user, id, body }) => {
    const { completed } = z.object({ completed: z.boolean() }).parse(body);
    await myLesson(user, id);
    await rows('UPDATE lessons SET completed = $2 WHERE id = $1', [id, completed]);
  },
  'POST lessons/:id/quiz': async ({ user, id, body }) => {
    const { answers } = z.object({ answers: z.array(z.string().max(300)).max(10) }).parse(body);
    const l = await myLesson(user, id);
    if (!l.quiz.length || answers.length !== l.quiz.length) throw new Oops(400, 'Please answer every question.');
    const wrong = l.quiz.filter((q: Row, i: number) => q.answer !== answers[i]).map((q: Row) => q.question);
    return transaction(async (q) => {
      await q('UPDATE lessons SET completed = true WHERE id = $1', [id]);
      return (await q('INSERT INTO quiz_scores (lesson_id, course_id, score, total_questions, wrong_questions) VALUES ($1, $2, $3, $4, $5) RETURNING id, score, total_questions', [id, l.course_id, l.quiz.length - wrong.length, l.quiz.length, wrong]))[0];
    });
  },
  // After a quiz: save how it felt, then ask the AI what to do next.
  'POST scores/:id/feedback': async ({ user, id, body }) => {
    const d = z.object({ confidence: z.number().int().min(1).max(10), struggled: topics, understood: topics, notes: z.string().trim().max(1000).default('') }).parse(body);
    const s = await one(`UPDATE quiz_scores q SET confidence_level = $3, struggle_topics = $4, understood_topics = $5, notes = $6 FROM courses c, lessons l
      WHERE q.id = $1 AND c.id = q.course_id AND l.id = q.lesson_id AND c.user_id = $2 RETURNING q.course_id, q.score, q.total_questions, c.title, l.lesson_title, l.objectives`, [id, user.id, d.confidence, d.struggled, d.understood, d.notes || null]);
    if (!s) throw missing();
    const [now, ...before] = (await history(s.course_id, id)).split('\n');
    const said = await askJson(user.id, feedbackShape,
      `You are a kind, honest tutor. Speak to the learner as "you", in short, plain sentences. Talk about their actual answers, not learning in general.
Talk only about the lesson just finished. Mention an earlier lesson only if it explains a mistake in this one. If every answer was right, say so and don't invent a problem.
"summary" is 2 or 3 sentences. "focus" names up to 3 ideas to look at again as short topics, like "Why main has to wait", never as instructions. It is an empty list if every answer was right and nothing felt hard. "steps" lists 2 or 3 small things to do now, in this course or on their own computer or paper.
Shape: {"summary":"","focus":[""],"steps":[""]}`,
      `Course: ${s.title}\nLesson just finished: ${s.lesson_title}\nIt taught: ${s.objectives.join('; ')}\nIt went like this: ${now}${before.length ? `\n\nEarlier lessons, newest first:\n${before.join('\n')}` : ''}`, 1500);
    // A rule decides this, not the AI, so the same score always gets the same answer.
    const feedback = { ...said, ready: s.score / s.total_questions >= 0.75 && d.confidence >= 4 };
    await rows('UPDATE quiz_scores SET feedback = $2 WHERE id = $1', [id, JSON.stringify(feedback)]);
    return feedback;
  },

  'GET courses/:id/tutor': async ({ user, id }) => {
    await myCourse(user, id);
    const [scores, chats] = await Promise.all([
      rows(`SELECT q.id, q.score, q.total_questions, q.confidence_level, q.struggle_topics, q.feedback, q.completed_at, l.lesson_title
        FROM quiz_scores q JOIN lessons l ON l.id = q.lesson_id WHERE q.course_id = $1 ORDER BY q.completed_at DESC`, [id]),
      rows('SELECT * FROM (SELECT id, message, response, created_at FROM tutor_chats WHERE course_id = $1 ORDER BY created_at DESC LIMIT 30) t ORDER BY created_at', [id]),
    ]);
    return { scores, chats };
  },
  'POST courses/:id/tutor': async ({ user, id, body }) => {
    const { message, lesson_id } = z.object({ message: text(2000), lesson_id: z.string().uuid().optional() }).parse(body);
    const c = await myCourse(user, id);
    const lesson = lesson_id ? await myLesson(user, lesson_id) : undefined;
    const before = (await rows('SELECT message, response FROM tutor_chats WHERE course_id = $1 ORDER BY created_at DESC LIMIT 4', [id])).reverse();
    const past = await history(id);
    const response = await chat(user.id, [
      { role: 'system', content: `You are a friendly tutor for the course "${c.title}" (${c.audience_level}). Explain in plain words, with a small example, in under 250 words unless asked for more. If you are not sure, say so. For exercises, give a hint before the answer.\n\nThe course:\n${await outlineOf(id)}${lesson?.content ? `\n\nThe lesson open right now, "${lesson.lesson_title}":\n${lesson.content.slice(0, 4000)}` : ''}${past ? `\n\nThe learner's quizzes:\n${past}` : ''}` },
      ...before.flatMap((b) => [{ role: 'user' as const, content: b.message }, { role: 'assistant' as const, content: b.response.slice(0, 1500) }]),
      { role: 'user', content: message },
    ]);
    return one('INSERT INTO tutor_chats (course_id, message, response) VALUES ($1, $2, $3) RETURNING id, message, response, created_at', [id, message, response]);
  },

  'GET courses/:id/next': async ({ user, id }) => (await myCourse(user, id)).next_lessons,
  'POST courses/:id/next': async ({ user, id }) => {
    const c = await myCourse(user, id);
    const past = await history(id);
    const { lessons } = await askJson(user.id, nextShape,
      `You suggest what to learn after a course. They know the course below, so never suggest its topics again. Go further, go deeper into one part, or go sideways into something that uses it. Each idea could be a short course of its own, with a specific title. If quizzes went badly, one or two may practise the weak spot in a new way. ${LANGUAGE}
Shape: {"lessons":[{"title":"","description":"why it fits this learner, one or two sentences","difficulty":"beginner, intermediate or advanced","category":""}]}`,
      `They just took: ${c.title} (${c.audience_level})\n${await outlineOf(id)}\n${past ? `Quizzes:\n${past}` : 'No quizzes taken yet.'}\nSuggest exactly 6.`, 2000);
    await rows('UPDATE courses SET next_lessons = $2 WHERE id = $1', [id, JSON.stringify(lessons)]);
    return lessons;
  },

  'GET courses/:id/roadmap': async ({ user, id }) => (await myCourse(user, id)).roadmap,
  'POST courses/:id/roadmap': async ({ user, id }) => {
    const c = await myCourse(user, id);
    const made = await askJson(user.id, roadmapShape,
      `You suggest practice projects and kinds of work for someone who finishes a course. Projects are things one person can really finish alone. Tasks are small and clear, in order. For work, name kinds of roles people search for. Never invent companies, pay or openings. If the course is a hobby or a trip, suggest projects that fit that. ${LANGUAGE}
Shape: {"projects":[{"title":"","difficulty":"beginner, intermediate or advanced","duration":"1-2 weeks","description":"","tasks":["","","","",""]}],"careers":[{"title":"","kind":"Job, Internship or Freelance","description":"what the work is like","needs":["","",""]}]}`,
      `Course: ${c.title} (${c.audience_level})\n${await outlineOf(id)}\nSuggest exactly 3 projects, one of each difficulty with 5 tasks each, and exactly 3 kinds of work.`, 3000);
    const roadmap = {
      projects: made.projects.map((p) => ({ ...p, tasks: p.tasks.map((t) => ({ text: t, done: false })) })),
      careers: made.careers.map((x) => ({ ...x, url: careerLink(x.title, x.kind) })),
    };
    await rows('UPDATE courses SET roadmap = $2 WHERE id = $1', [id, JSON.stringify(roadmap)]);
    return roadmap;
  },
  'PATCH courses/:id/roadmap': async ({ user, id, body }) => {
    const { project, task, done } = z.object({ project: z.number().int().min(0).max(9), task: z.number().int().min(0).max(9), done: z.boolean() }).parse(body);
    await myCourse(user, id);
    // Changes one tick in place, so two quick clicks can't undo each other.
    await rows(`UPDATE courses SET roadmap = jsonb_set(roadmap, ARRAY['projects', $2, 'tasks', $3, 'done'], $4::jsonb, false) WHERE id = $1 AND roadmap IS NOT NULL`, [id, String(project), String(task), String(done)]);
  },
};

const isId = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export async function handle(req: Request): Promise<Response> {
  try {
    const address = new URL(req.url);
    const path = (address.searchParams.get('path') ?? address.pathname.replace(/^\/api\/?/, '')).replace(/\/$/, '');
    let body: unknown = {};
    if (req.method !== 'GET') {
      // Other websites can't send JSON here without the browser asking first, and we never say yes.
      if (!req.headers.get('content-type')?.startsWith('application/json')) throw new Oops(415, 'Please send JSON.');
      const raw = await req.text();
      if (raw.length > 20_000) throw new Oops(413, 'That is too long.');
      try { body = raw ? JSON.parse(raw) : {}; } catch { throw new Oops(400, 'That is not valid JSON.'); }
    }

    const parts = path.split('/');
    const name = `${req.method} ${parts.map((p) => (isId(p) ? ':id' : p)).join('/')}`;
    const id = parts.find(isId) ?? '';
    if (name === 'POST auth/signup') return await signUp(req, body);
    if (name === 'POST auth/signin') return await signIn(req, body);
    if (name === 'POST auth/signout') return await signOut(req);
    if (name === 'GET shared/:id') {
      const course = await one(`SELECT title, audience_level, duration, modules FROM (${TREE} WHERE c.share_id = $1) t`, [id]);
      if (!course) throw new Oops(404, 'This course is not shared any more.');
      return Response.json(course);
    }

    const user = await whoIs(req);
    if (name === 'GET auth/me') return Response.json({ user: user ?? null }, { headers: { 'cache-control': 'no-store' } });
    if (!Object.hasOwn(routes, name)) throw missing();
    if (!user) throw new Oops(401, 'Please sign in again.');
    return Response.json((await routes[name]({ user, id, body })) ?? null, { headers: { 'cache-control': 'no-store' } });
  } catch (e) {
    if (e instanceof Oops) return Response.json({ error: e.message }, { status: e.status });
    if (e instanceof z.ZodError) return Response.json({ error: e.issues[0].code === 'custom' || /^(Please|Your)/.test(e.issues[0].message) ? e.issues[0].message : `Please check: ${e.issues[0].path.join(' ') || 'your answers'}.` }, { status: 400 });
    console.error(e);
    return Response.json({ error: 'Something went wrong on our side. Please try again.' }, { status: 500 });
  }
}
