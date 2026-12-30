// Needs the site running (npm run dev) with a test database. Uses a few AI answers.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { before, test } from 'node:test';

const BASE = process.env.BASE ?? 'http://localhost:8080';
const ip = `test-${randomUUID()}`;
const person = () => {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(`${BASE}/api/${path}`, { method, headers: { 'content-type': 'application/json', 'x-real-ip': ip, cookie, ...headers }, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body ?? {}) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, data: await res.json(), set };
  };
};
const email = `a-${randomUUID()}@example.com`, password = 'correct horse 1';
const ana = person(), bob = person(), nobody = person();
let course, lesson;

before(async () => {
  assert.equal((await ana('POST', 'auth/signup', { email, password, full_name: 'Ana' })).status, 200);
  assert.equal((await bob('POST', 'auth/signup', { email: `b-${email}`, password, full_name: 'Bob' })).status, 200);
  const made = await ana('POST', 'courses', { title: 'Go', audience_level: 'beginner', duration: '1-2 hours' });
  assert.equal(made.status, 200, JSON.stringify(made.data));
  course = made.data;
  lesson = course.modules[0].lessons[0];
});

test('accounts', async () => {
  const again = person();
  assert.equal((await again('POST', 'auth/signup', { email: email.toUpperCase(), password, full_name: 'X' })).status, 409);
  assert.equal((await again('POST', 'auth/signup', { email: 'c@example.com', password: 'short', full_name: 'X' })).status, 400);
  assert.equal((await again('POST', 'auth/signin', { email, password: 'wrong' })).status, 401);
  assert.equal((await again('POST', 'auth/signin', { email: 'who@example.com', password })).status, 401);
  const ok = await again('POST', 'auth/signin', { email: ` ${email.toUpperCase()} `, password });
  assert.equal(ok.status, 200);
  assert.match(ok.set, /HttpOnly; SameSite=Lax/);
  assert.equal(JSON.stringify(ok.data).includes('hash'), false);
  assert.equal((await again('GET', 'auth/me')).data.user.email, email);
  await again('POST', 'auth/signout');
  assert.equal((await again('GET', 'auth/me')).data.user, null);
});

test('guessing a password is stopped', async () => {
  const thief = person();
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await thief('POST', 'auth/signin', { email: `b-${email}`, password: `guess ${i}` })).status);
  assert.deepEqual(codes, [...Array(10).fill(401), 429, 429]);
});

test('nobody can touch another person’s things', async () => {
  const folder = (await ana('POST', 'folders', { name: 'Mine', color: '#3B82F6' })).data;
  const score = (await ana('POST', `lessons/${(await ana('POST', `lessons/${course.modules[1].lessons[0].id}/write`)).data.id}/quiz`, { answers: ['a', 'a', 'a', 'a'] })).data;
  const tries = [
    ['PATCH', `courses/${course.id}`, { folder_id: null }], ['DELETE', `courses/${course.id}`], ['POST', `courses/${course.id}/share`, { on: true }],
    ['POST', `lessons/${lesson.id}/write`], ['PATCH', `lessons/${lesson.id}`, { completed: true }], ['POST', `lessons/${lesson.id}/quiz`, { answers: [] }],
    ['POST', `scores/${score.id}/feedback`, { confidence: 5 }], ['GET', `courses/${course.id}/tutor`], ['POST', `courses/${course.id}/tutor`, { message: 'hi' }],
    ['GET', `courses/${course.id}/next`], ['POST', `courses/${course.id}/next`], ['GET', `courses/${course.id}/roadmap`], ['POST', `courses/${course.id}/roadmap`],
    ['PATCH', `courses/${course.id}/roadmap`, { project: 0, task: 0, done: true }], ['DELETE', `folders/${folder.id}`],
    ['POST', 'courses', { title: 'x', audience_level: 'beginner', duration: '1-2 hours', folder_id: folder.id }],
  ];
  for (const t of tries) {
    assert.equal((await bob(...t)).status, 404, t.join(' '));
    assert.equal((await nobody(...t)).status, 401, t.join(' '));
  }
  assert.deepEqual((await bob('GET', 'courses')).data, []);
  assert.deepEqual((await bob('GET', 'folders')).data, []);
});

test('a lesson opened in five tabs is saved once, and the quiz is marked by the server', async () => {
  const opened = await Promise.all(Array.from({ length: 5 }, () => ana('POST', `lessons/${lesson.id}/write`)));
  assert.equal(new Set(opened.map((o) => JSON.stringify(o.data))).size, 1);
  const { quiz } = opened[0].data;
  const answers = quiz.map((q, i) => (i ? q.answer : q.options.find((o) => o !== q.answer)));
  const score = (await ana('POST', `lessons/${lesson.id}/quiz`, { answers })).data;
  assert.deepEqual([score.score, score.total_questions], [quiz.length - 1, quiz.length]);
  assert.equal((await ana('POST', `lessons/${lesson.id}/quiz`, { answers: ['x'] })).status, 400);
  const said = await ana('POST', `scores/${score.id}/feedback`, { confidence: 4, struggled: ['Pointers'], understood: [], notes: '' });
  assert.equal(typeof said.data.summary, 'string');
  const tutor = (await ana('GET', `courses/${course.id}/tutor`)).data;
  const saved = tutor.scores.find((s) => s.id === score.id);
  assert.deepEqual([saved.confidence_level, saved.struggle_topics, saved.feedback], [4, ['Pointers'], said.data]);
});

test('ticks clicked together are all kept', async () => {
  await ana('POST', `courses/${course.id}/roadmap`);
  await Promise.all([0, 1, 2].map((task) => ana('PATCH', `courses/${course.id}/roadmap`, { project: 0, task, done: true })));
  const { projects, careers } = (await ana('GET', `courses/${course.id}/roadmap`)).data;
  assert.deepEqual(projects[0].tasks.slice(0, 3).map((t) => t.done), [true, true, true]);
  assert.ok(careers.every((c) => /^https:\/\/(www\.linkedin|www\.upwork)\.com\//.test(c.url)));
});

test('sharing can be switched on and off, and shows no private details', async () => {
  const { share_id } = (await ana('POST', `courses/${course.id}/share`, { on: true })).data;
  assert.equal((await ana('POST', `courses/${course.id}/share`, { on: true })).data.share_id, share_id);
  const seen = await nobody('GET', `shared/${share_id}`);
  assert.deepEqual(Object.keys(seen.data).sort(), ['audience_level', 'duration', 'modules', 'title']);
  await ana('POST', `courses/${course.id}/share`, { on: false });
  assert.equal((await nobody('GET', `shared/${share_id}`)).status, 404);
});

test('bad requests get a clear answer', async () => {
  assert.equal((await ana('POST', 'folders', '{oops')).status, 400);
  assert.equal((await ana('POST', 'folders', { name: 'x', color: 'red' })).status, 400);
  assert.equal((await ana('POST', 'folders', 'name=x', { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await ana('POST', 'folders', { name: 'x'.repeat(30000), color: '#ffffff' })).status, 413);
  for (const p of ['nope', 'courses/abc', 'constructor', "courses/' OR 1=1"]) assert.equal((await ana('GET', p)).status, 404, p);
});

test('deleting a folder keeps its courses, and a course goes with its scores and chats', async () => {
  const folder = (await ana('POST', 'folders', { name: 'Go', color: '#10B981' })).data;
  await ana('PATCH', `courses/${course.id}`, { folder_id: folder.id });
  await ana('DELETE', `folders/${folder.id}`);
  assert.equal((await ana('GET', 'courses')).data[0].folder_id, null);
  assert.equal((await ana('POST', `courses/${course.id}/tutor`, { message: 'What is Go?' })).status, 200);
  assert.equal((await ana('DELETE', `courses/${course.id}`)).status, 200);
  assert.deepEqual((await ana('GET', 'courses')).data, []);
});

test('a perfect score means ready, a poor one doesn’t', async () => {
  const c = (await ana('POST', 'courses', { title: 'SQL', audience_level: 'beginner', duration: '1-2 hours' })).data;
  const { id, quiz } = (await ana('POST', `lessons/${c.modules[0].lessons[0].id}/write`)).data;
  const after = async (answers) => {
    const score = (await ana('POST', `lessons/${id}/quiz`, { answers })).data;
    return (await ana('POST', `scores/${score.id}/feedback`, { confidence: 8 })).data.ready;
  };
  assert.equal(await after(quiz.map(() => 'no')), false);
  assert.equal(await after(quiz.map((q) => q.answer)), true);
});
