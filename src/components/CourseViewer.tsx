import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import { lessonsOf, progressOf, toMarkdown, type Course, type Lesson, type NewCourse } from '@/lib/types';
import { ArrowLeft, BookOpen, Brain, CheckCircle, Circle, Download, ExternalLink, Link2, Play, Printer, RefreshCw, Rocket, Share2, Target, TrendingUp, Unlink } from 'lucide-react';
import AITutor from './AITutor';
import LearningPath from './LearningPath';
import LearningRoadmap from './LearningRoadmap';
import Markdown from './Markdown';
import ModuleCheckpoint from './ModuleCheckpoint';
import QuizModal, { type Result } from './QuizModal';
import ThemeToggle from './ThemeToggle';

interface Props {
  course: Course;
  allCourses: Course[];
  onBack: () => void;
  onLessonDone: (id: string, done: boolean) => Promise<boolean>;
  onLessonChange: (id: string, next: Partial<Lesson>) => void;
  onCourseChange: (id: string, next: Partial<Course>) => void;
  onCourseSelect: (id: string) => void;
  onCreateCourse: (data: NewCourse) => Promise<Course | undefined>;
}

const tabs = [['content', 'Lessons', BookOpen], ['tutor', 'AI Tutor', Brain], ['learning-path', 'Progress', TrendingUp], ['roadmap', 'Roadmap', Rocket]] as const;

const CourseViewer = ({ course, allCourses, onBack, onLessonDone, onLessonChange, onCourseChange, onCourseSelect, onCreateCourse }: Props) => {
  const all = lessonsOf(course);
  // Opens where the learner stopped.
  const [lessonId, setLessonId] = useState(() => (all.find((l) => !l.completed) ?? all[0]).id);
  const [tab, setTab] = useState('content');
  const [failure, setFailure] = useState('');
  const [quiz, setQuiz] = useState(false);
  const [result, setResult] = useState<Result>();
  const writing = useRef(new Set<string>());
  const top = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const index = all.findIndex((l) => l.id === lessonId);
  const lesson = all[index];
  const next = all[index + 1];
  const done = all.filter((l) => l.completed).length;
  const progress = progressOf(course);
  const moduleIndex = course.modules.findIndex((m) => m.lessons.includes(lesson));

  const write = useCallback(async (id: string) => {
    if (writing.current.has(id)) return;
    writing.current.add(id);
    setFailure('');
    try {
      onLessonChange(id, await api<Lesson>(`lessons/${id}/write`, 'POST'));
    } catch (e) {
      setFailure(messageOf(e));
    } finally {
      writing.current.delete(id);
    }
  }, [onLessonChange]);

  const written = !!lesson.content;
  useEffect(() => { if (tab === 'content' && !written) write(lessonId); }, [tab, written, lessonId, write]);

  const open = (id: string) => {
    setLessonId(id);
    setFailure('');
    setQuiz(false);
    setResult(undefined);
    top.current?.scrollIntoView();
  };

  const download = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([toMarkdown(course)], { type: 'text/markdown' }));
    link.download = `${course.title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'course'}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };

  const print = () => {
    const box = document.createElement('div');
    box.className = 'print-only';
    document.body.append(box);
    const root = createRoot(box);
    flushSync(() => root.render(<Markdown>{toMarkdown(course)}</Markdown>));
    window.addEventListener('afterprint', () => { root.unmount(); box.remove(); }, { once: true });
    window.print();
  };

  const share = async (on: boolean) => {
    try {
      const { share_id } = await api<{ share_id: string | null }>(`courses/${course.id}/share`, 'POST', { on });
      onCourseChange(course.id, { share_id });
      if (!share_id) return void toast({ title: 'The link no longer works', description: 'Only you can see this course now.' });
      const url = `${location.origin}/shared/${share_id}`;
      const copied = await navigator.clipboard.writeText(url).then(() => true, () => false);
      toast({ title: copied ? 'Link copied' : 'Here is your link', description: `Anyone with this link can read the course: ${url}` });
    } catch (e) {
      toast({ title: 'Sharing did not change', description: messageOf(e), variant: 'destructive' });
    }
  };

  return (
    <div ref={top} className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-green-50 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900">
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button onClick={onBack} variant="ghost" size="sm"><ArrowLeft className="h-4 w-4 sm:mr-2" /><span className="max-sm:sr-only">My Courses</span></Button>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-gray-900 dark:text-gray-100 truncate">{course.title}</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400 first-letter:uppercase">{course.audience_level} • {course.duration}</p>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Share2 className="h-4 w-4 sm:mr-2" /><span className="max-sm:sr-only">Save or share</span></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={download}><Download className="h-4 w-4 mr-2" />Download as Markdown</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setTimeout(print, 50)}><Printer className="h-4 w-4 mr-2" />Print or save as PDF</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => share(true)}><Link2 className="h-4 w-4 mr-2" />Copy a public link</DropdownMenuItem>
              {course.share_id && <DropdownMenuItem onSelect={() => share(false)}><Unlink className="h-4 w-4 mr-2" />Stop sharing</DropdownMenuItem>}
            </DropdownMenuContent>
          </DropdownMenu>
          <ThemeToggle />
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto mb-6">
            {tabs.map(([id, name, Icon]) => <TabsTrigger key={id} value={id} className="gap-2 py-2"><Icon className="h-4 w-4" />{name}</TabsTrigger>)}
          </TabsList>

          <TabsContent value="content">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
              <Card className="lg:col-span-1 bg-white dark:bg-gray-800 shadow-lg border-0 lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto">
                <CardHeader className="bg-gradient-to-r from-blue-700 to-green-700 text-white rounded-t-lg">
                  <CardTitle className="text-lg">Course Progress</CardTitle>
                  <CardDescription className="text-white">{done} of {all.length} lessons completed</CardDescription>
                  <Progress value={progress} className="h-2" aria-label="Course progress" />
                </CardHeader>
                <CardContent className="p-4">
                  <details open={window.innerWidth >= 1024}>
                    <summary className="lg:hidden cursor-pointer font-medium">All lessons</summary>
                    <nav className="space-y-4 mt-2" aria-label="Lessons">
                      {course.modules.map((m, i) => (
                        <div key={m.id}>
                          <h3 className="font-medium text-sm mb-1">Module {i + 1}: {m.module_title}</h3>
                          {m.lessons.map((l) => (
                            <button key={l.id} onClick={() => open(l.id)} aria-current={l.id === lessonId || undefined}
                              className={`w-full p-2 rounded-lg text-sm text-left flex items-start gap-2 ${l.id === lessonId ? 'bg-blue-100 text-blue-900 dark:bg-blue-900 dark:text-blue-50' : 'hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
                              {l.completed ? <CheckCircle aria-label="Done" className="h-4 w-4 mt-0.5 shrink-0 text-green-600 dark:text-green-400" /> : <Circle className="h-4 w-4 mt-0.5 shrink-0 text-gray-400" />}
                              {l.lesson_title}
                            </button>
                          ))}
                        </div>
                      ))}
                    </nav>
                  </details>
                </CardContent>
              </Card>

              <div className="lg:col-span-3 space-y-6 min-w-0">
                <Card className="bg-white dark:bg-gray-800 shadow-lg border-0">
                  <CardHeader>
                    <CardDescription>Module {moduleIndex + 1} • Lesson {course.modules[moduleIndex].lessons.indexOf(lesson) + 1}</CardDescription>
                    <div className="flex items-start justify-between gap-4">
                      <CardTitle className="text-2xl">{lesson.lesson_title}</CardTitle>
                      {lesson.completed && <Badge className="shrink-0 bg-green-100 text-green-900 hover:bg-green-100"><CheckCircle className="h-3 w-3 mr-1" />Completed</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <h3 className="flex items-center gap-2 font-medium mb-2"><Target className="h-5 w-5 text-blue-600 dark:text-blue-400" />What you’ll learn</h3>
                    <ul className="list-disc pl-6 space-y-1">{lesson.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul>
                  </CardContent>
                </Card>

                <Card className="bg-white dark:bg-gray-800 shadow-lg border-0">
                  <CardContent className="p-6">
                    {lesson.content ? <Markdown>{lesson.content}</Markdown> : failure ? (
                      <div role="alert" className="text-center py-8 space-y-4">
                        <p>{failure}</p>
                        <Button onClick={() => write(lessonId)}><RefreshCw className="h-4 w-4 mr-2" />Try again</Button>
                      </div>
                    ) : (
                      <div role="status" className="space-y-3 py-2">
                        <p className="flex items-center gap-2 font-medium"><Brain className="h-5 w-5 animate-pulse text-blue-600" />Writing this lesson for you. It takes a few seconds, the first time only.</p>
                        {[90, 100, 75, 95, 60].map((w) => <div key={w} style={{ width: `${w}%` }} className="h-4 rounded bg-gray-200 dark:bg-gray-700 animate-pulse" />)}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {lesson.free_resources.length > 0 && (
                  <Card className="bg-white dark:bg-gray-800 shadow-lg border-0">
                    <CardHeader><CardTitle className="text-lg">Look these up</CardTitle></CardHeader>
                    <CardContent className="grid gap-3">
                      {lesson.free_resources.map((r, i) => (
                        <a key={i} href={r.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-3 border dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
                          <ExternalLink className="h-4 w-4 shrink-0 text-purple-600 dark:text-purple-400" />
                          <span><b className="font-medium">{r.title}</b><br /><span className="text-sm text-muted-foreground">Search on {r.kind === 'video' ? 'YouTube' : 'Google'}</span></span>
                        </a>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {lesson.content && (
                  <div className="flex flex-wrap gap-3">
                    <Button onClick={() => setQuiz(true)} className="bg-orange-700 hover:bg-orange-800 text-white"><Play className="h-4 w-4 mr-2" />Take Quiz</Button>
                    <Button variant="outline" onClick={() => onLessonDone(lesson.id, !lesson.completed)}><CheckCircle className="h-4 w-4 mr-2" />{lesson.completed ? 'Mark as not done' : 'Mark as Complete'}</Button>
                    {next && <Button variant="outline" onClick={() => open(next.id)} className="sm:ml-auto">Next lesson</Button>}
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="tutor"><AITutor course={course} lesson={lesson} /></TabsContent>
          <TabsContent value="learning-path"><LearningPath courses={allCourses} currentCourse={course} onCourseSelect={onCourseSelect} onCreateCourse={onCreateCourse} /></TabsContent>
          <TabsContent value="roadmap"><LearningRoadmap course={course} /></TabsContent>
        </Tabs>
      </div>

      {quiz && <QuizModal lesson={lesson} onClose={() => setQuiz(false)} onSaved={() => onLessonChange(lesson.id, { completed: true })} onContinue={(r) => { setQuiz(false); setResult(r); }} />}
      {result && <ModuleCheckpoint lesson={lesson} result={result} hasNext={!!next} onClose={() => setResult(undefined)} onNext={() => next && open(next.id)} />}
    </div>
  );
};

export default CourseViewer;
