export interface Question { question: string; options: string[]; answer: string }
export interface Resource { title: string; kind: 'video' | 'article'; url: string }
export interface Lesson { id: string; lesson_title: string; objectives: string[]; /** Empty until the lesson is opened for the first time. */ content: string | null; quiz: Question[]; free_resources: Resource[]; completed: boolean }
export interface Module { id: string; module_title: string; lessons: Lesson[] }
export interface Course { id: string; title: string; audience_level: string; duration: string; instructions: string | null; folder_id: string | null; share_id: string | null; created_at: string; modules: Module[] }
export interface NewCourse { title: string; audience_level: string; duration: string; instructions?: string; folder_id?: string | null }
export interface Folder { id: string; name: string; color: string; created_at: string }
export interface Feedback { summary: string; focus: string[]; steps: string[]; ready: boolean }
export interface Score { id: string; score: number; total_questions: number; confidence_level: number | null; struggle_topics: string[]; feedback: Feedback | null; completed_at: string; lesson_title: string }
export interface Chat { id: string; message: string; response: string; created_at: string }
export interface NextLesson { title: string; description: string; difficulty: string; category: string }
export interface Project { title: string; difficulty: string; duration: string; description: string; tasks: { text: string; done: boolean }[] }
export interface Career { title: string; kind: string; description: string; needs: string[]; url: string }
export interface Roadmap { projects: Project[]; careers: Career[] }

export const LEVELS = ['beginner', 'intermediate', 'advanced'];
export const DURATIONS = ['1-2 hours', '3-5 hours', '6-10 hours', '10+ hours'];

export const lessonsOf = (c: Pick<Course, 'modules'>) => c.modules.flatMap((m) => m.lessons);
export const progressOf = (c: Pick<Course, 'modules'>) => {
  const all = lessonsOf(c);
  return all.length ? Math.round((all.filter((l) => l.completed).length / all.length) * 100) : 0;
};
export const statusOf = (progress: number) =>
  progress === 0 ? { status: 'Not Started', color: 'bg-gray-500 hover:bg-gray-500' }
    : progress < 100 ? { status: 'In Progress', color: 'bg-blue-600 hover:bg-blue-600' }
      : { status: 'Completed', color: 'bg-green-700 hover:bg-green-700' };
export const levelColor = (level: string) => (level === 'beginner' ? 'secondary' : level === 'intermediate' ? 'default' : 'destructive') as 'secondary' | 'default' | 'destructive';

/** The whole course as one document, for downloading, printing and sharing. */
export const toMarkdown = (c: Pick<Course, 'title' | 'audience_level' | 'duration' | 'modules'>) => [
  `# ${c.title}`, `Level: ${c.audience_level}. Time: ${c.duration}.`,
  ...c.modules.flatMap((m, i) => [`## Module ${i + 1}: ${m.module_title}`, ...m.lessons.flatMap((l, j) => [
    `### ${i + 1}.${j + 1} ${l.lesson_title}`,
    `You will learn:\n\n${l.objectives.map((o) => `- ${o}`).join('\n')}`,
    // Headings inside a lesson sit below the lesson's own heading.
    l.content ? l.content.replace(/```[\s\S]*?```|^(#{1,3}) /gm, (found, marks) => (marks ? `${'#'.repeat(Math.min(6, marks.length + 2))} ` : found)) : '*This lesson has not been opened yet, so it is not written.*',
    ...(l.free_resources.length ? [`Look up:\n\n${l.free_resources.map((r) => `- [${r.title}](${r.url})`).join('\n')}`] : []),
  ])]),
].join('\n\n');
