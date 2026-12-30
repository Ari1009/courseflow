# CourseFlow

Type what you want to learn. CourseFlow plans a course, writes each lesson when you open it, and uses your quiz results to decide how to explain the next one.

**[Open the live site](https://courseflow-rosy.vercel.app)** · [Watch the demo](https://www.youtube.com/watch?v=khp38b4z5MU) (recorded on an older version)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/lesson-dark.png">
  <img alt="A lesson about Go channels, with the course outline and progress on the left" src="docs/lesson.png">
</picture>

**On this page:** [Features](#features) · [Tech stack](#tech-stack) · [Architecture](#architecture) · [API](#api) · [Run it yourself](#run-it-yourself) · [Tests](#tests) · [Limits](#limits)

## Features

| | |
|---|---|
| **Courses on anything** | Give a topic, a level and how much time you have. The AI plans the modules and lessons. |
| **Lessons that adapt** | The AI is told what you got wrong and what felt hard, so the next lesson can explain it again in a new way. |
| **Quizzes with feedback** | Four questions per lesson. Then you say how it felt, and the AI tells you what to look at again. |
| **AI tutor** | Chat about the lesson you have open. It knows your course and your scores. |
| **Roadmap** | Projects with tasks to tick off, and kinds of work to search for. |
| **What to learn next** | Ideas for follow-up courses. One click makes the course. |
| **Save or share** | Download as Markdown, print to PDF, or copy a public link that you can switch off. |
| **The rest** | Folders with drag and drop, progress, dark mode, and a layout for phones. |

| Your courses | Feedback after a quiz | Projects to build |
|---|---|---|
| ![Dashboard with two courses and progress](docs/dashboard.png) | ![AI feedback on a quiz](docs/feedback.png) | ![Three projects with tasks to tick off](docs/roadmap.png) |

## Tech stack

| Part | Built with |
|---|---|
| **Front end** | React 18, TypeScript, Vite 5, React Router 6 |
| **Design** | Tailwind CSS 3, shadcn/ui, Radix UI, Lucide icons |
| **Lesson text** | react-markdown, remark-gfm, Tailwind Typography |
| **Server** | Node.js and TypeScript, as one Vercel Function using the web `Request` and `Response` |
| **Database** | PostgreSQL on Neon, plain SQL through `pg` |
| **AI** | Groq, with GPT-OSS 120B first, then GPT-OSS 20B and Qwen 3.8 27B as backups |
| **Checking input and AI answers** | Zod |
| **Accounts** | Written here with `node:crypto`: scrypt passwords and cookie sessions |
| **Tests and checks** | Node's own test runner, the TypeScript compiler, ESLint |
| **Hosting** | Vercel, deployed on every push to `main` |

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>React app"]
  subgraph V["Vercel"]
    S["Static files"]
    A["api/index.ts<br/>the only function"]
    R["server/app.ts<br/>routes and owner checks"]
    U["server/auth.ts<br/>accounts and sessions"]
    I["server/ai.ts<br/>prompts out, checked answers in"]
    D["server/db.ts<br/>queries and limits"]
  end
  P[("PostgreSQL<br/>on Neon")]
  G["Groq<br/>3 models, tried in order"]

  B -->|page| S
  B -->|"/api + session cookie"| A
  A --> R
  R --> U
  R --> I
  R --> D
  U --> D
  I --> D
  D --> P
  I --> G
```

The browser never talks to the database or to Groq, so no key ever reaches it.

### How a lesson adapts

```mermaid
sequenceDiagram
  actor You
  participant S as Server
  participant DB as PostgreSQL
  participant AI as Groq

  You->>S: Send quiz answers
  S->>DB: Mark them and save the score
  You->>S: Say how sure you feel and what was hard
  S->>AI: This quiz and the earlier ones
  AI-->>S: What to look at again
  S-->>You: Feedback
  You->>S: Open the next lesson
  S->>DB: Is it written already?
  DB-->>S: Not yet
  S->>AI: Lesson goals and your last quiz results
  AI-->>S: Lesson and quiz as JSON
  S->>S: Check the shape with Zod
  S->>DB: Save it, so it is written only once
  S-->>You: A lesson that fits you
```

### Data

```mermaid
erDiagram
  users ||--o{ sessions : "signs in with"
  users ||--o{ folders : has
  users ||--o{ courses : owns
  folders |o--o{ courses : groups
  courses ||--|{ modules : "split into"
  modules ||--|{ lessons : contains
  lessons ||--o{ quiz_scores : "tested by"
  courses ||--o{ quiz_scores : collects
  courses ||--o{ tutor_chats : "talked about in"
```

There is one more table, `limits`, which counts sign-ins, new accounts and AI answers.

### Decisions worth knowing

- **Lessons are written when opened, not all at once.** That is what lets quiz results change them. It also saves AI answers on lessons nobody reads.
- **An AI answer is never trusted.** It has to match a Zod shape. If it doesn't, or if the model is busy or retired, the next model gets a try. If all fail, you see an error, never filler text.
- **The AI doesn't write web addresses or HTML.** Addresses it makes up often don't exist, so resources and jobs open a search instead. HTML inside a lesson is shown as text and never run.
- **"Ready for the next lesson" is a rule, not the AI's opinion.** The same score and confidence always give the same result.
- **Every route checks the owner.** Someone else's course gives the same "not found" as one that doesn't exist.
- **A stolen copy of the database can't be used to sign in.** Passwords are hashed with scrypt and session tokens with SHA-256. The cookie is HttpOnly, so scripts on the page can't read it.
- **Table changes run before each build.** The lock lives inside one transaction, because Neon's shared connections can keep any other lock held and block the next deploy.

### Folders

```
api/index.ts          entry point on Vercel
server/
  app.ts              routes
  auth.ts             sign up, sign in, sessions
  ai.ts               Groq, backup models, shape checks
  db.ts               connections, transactions, limits
  schema.sql          tables
scripts/migrate.mjs   creates the tables before each build
src/
  pages/              main page, shared course, not found
  components/         course viewer, quiz, tutor, roadmap, folders
  hooks/  contexts/   loading and changing data, the signed-in user
  lib/                API calls and types
tests/api.test.mjs    server tests
```

## API

Everything except the first two rows needs a session cookie.

| Route | What it does |
|---|---|
| `POST /api/auth/signup` `signin` `signout`, `GET /api/auth/me` | Accounts |
| `GET /api/shared/:id` | A course its owner has shared |
| `GET` `POST /api/folders`, `DELETE /api/folders/:id` | Folders |
| `GET` `POST /api/courses`, `PATCH` `DELETE /api/courses/:id` | Courses. `POST` plans one with the AI, `PATCH` moves it to a folder |
| `POST /api/courses/:id/share` | Turn the public link on or off |
| `POST /api/lessons/:id/write` | Get a lesson, writing it first if needed |
| `PATCH /api/lessons/:id` | Mark as done or not done |
| `POST /api/lessons/:id/quiz` | Mark the answers |
| `POST /api/scores/:id/feedback` | Say how it felt, get AI feedback |
| `GET` `POST /api/courses/:id/tutor` | Chat history and scores, or a new question |
| `GET` `POST /api/courses/:id/next` | Ideas for what to learn next |
| `GET` `POST` `PATCH /api/courses/:id/roadmap` | Projects and kinds of work. `PATCH` ticks a task |

## Run it yourself

You need Node 22 or newer, a PostgreSQL database ([Neon](https://neon.com) has a free one) and a free [Groq key](https://console.groq.com/keys).

```bash
git clone https://github.com/Ari1009/CourseFlow.git
cd CourseFlow
npm install
```

Create `.env.local`:

| Name | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | yes | `postgres://...` |
| `GROQ_API_KEY` | yes | Your Groq key |
| `GROQ_MODELS` | no | Models to try, in order, separated by commas |

```bash
npm run migrate   # create the tables
npm run dev       # http://localhost:8080
```

To put it on Vercel, import the repo, add a Neon database from the Storage tab, add `GROQ_API_KEY`, and redeploy. The build creates the tables.

## Tests

```bash
npm test        # with npm run dev running in another terminal
npm run check   # types
npm run lint
```

`npm test` makes real accounts and uses a few AI answers, so point it at a test database. It covers accounts, password guessing, opening someone else's course, a lesson opened in five tabs at once, quiz marking, sharing and deleting.

## Limits

- Each account gets 40 AI answers a day. All visitors share one free Groq plan, so it can still run out on a busy day.
- There is no "forgot password" yet, because the site doesn't send email.
- The AI can be wrong. Check anything important.
