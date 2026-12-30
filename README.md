# CourseFlow

Type what you want to learn. CourseFlow plans a course, writes each lesson when you open it, and changes the next ones to fit how your quizzes went.

**Live:** https://courseflow-rosy.vercel.app

## What it does

- **Courses on anything.** You give a topic, a level and how much time you have. The AI plans the modules and lessons.
- **Lessons that adapt.** A lesson is written the first time you open it. The AI is told what you got wrong and what you found hard, so it can explain that again.
- **Quizzes with feedback.** Four questions per lesson. Afterwards you say how it felt, and the AI tells you what to look at again.
- **A tutor.** Chat about the lesson you have open. It knows your course and your scores.
- **A roadmap.** Projects with tasks to tick off, and kinds of work to search for.
- **Folders, progress and dark mode.**
- **Save or share.** Download a course as Markdown, print it to PDF, or copy a public link that you can switch off.

## How it works

```
React (Vite)  ->  one Vercel function (api/ and server/)  ->  Postgres on Neon
                                                          ->  Groq
```

- `server/app.ts` has every route. Each one checks that the course belongs to the person asking.
- `server/auth.ts` handles accounts. Passwords are hashed with scrypt. The session lives in a cookie that page scripts can't read, and the database keeps only its hash.
- `server/ai.ts` talks to Groq. If one model is busy or retired, it tries the next. An answer with the wrong shape is thrown away, never shown.
- `server/schema.sql` has the tables. It runs before every build and is safe to run again.

Links for videos, articles and jobs are searches, because web addresses written by an AI often don't exist.

## Run it yourself

You need Node 20 or newer, a Postgres database ([Neon](https://neon.com) has a free one) and a free [Groq](https://console.groq.com/keys) key.

```bash
git clone https://github.com/Ari1009/CourseFlow.git
cd CourseFlow
npm install
```

Create `.env.local`:

```
DATABASE_URL=postgres://...
GROQ_API_KEY=...
```

Then create the tables and start it on http://localhost:8080:

```bash
npm run migrate
npm run dev
```

`GROQ_MODELS` is optional: a list of Groq models to try, in order, separated by commas.

With the site running, `npm test` checks accounts, privacy, quizzes, folders and sharing. Use a test database for it.

## Good to know

- Each account gets 40 AI answers a day, so the free Groq plan isn't used up by one person.
- There is no "forgot password" yet, because the site doesn't send email.
