import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { useSaved } from '@/hooks/useSaved';
import { levelColor, progressOf, type Course, type NewCourse, type NextLesson } from '@/lib/types';
import { ArrowRight, Award, Brain, Play, RefreshCw, Rocket, TrendingUp } from 'lucide-react';

interface Props {
  courses: Course[];
  currentCourse?: Course;
  onCourseSelect: (id: string) => void;
  /** Makes the course and opens it. */
  onCreateCourse: (data: NewCourse) => Promise<Course | undefined>;
}
const card = 'bg-white dark:bg-gray-800 shadow-lg border-0';

const Suggestions = ({ course, onCreateCourse }: { course: Course; onCreateCourse: Props['onCreateCourse'] }) => {
  const { data, busy, make } = useSaved<NextLesson[]>(`courses/${course.id}/next`);
  const [making, setMaking] = useState('');

  const start = async (l: NextLesson) => {
    setMaking(l.title);
    await onCreateCourse({ title: l.title, audience_level: l.difficulty, duration: '1-2 hours', instructions: `${l.description} The learner has already taken "${course.title}".`.slice(0, 1000) });
    setMaking('');
  };

  return (
    <Card className={card}>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div className="space-y-1.5"><CardTitle className="flex items-center gap-2 text-2xl"><Brain className="h-6 w-6 text-purple-600 dark:text-purple-400" />What to learn next</CardTitle><CardDescription>Ideas from this course and your quiz results</CardDescription></div>
        {data && <Button onClick={make} disabled={busy} variant="outline" size="sm"><RefreshCw className={`h-4 w-4 mr-2 ${busy ? 'animate-spin' : ''}`} />{busy ? 'Thinking…' : 'New ideas'}</Button>}
      </CardHeader>
      <CardContent>
        {data === undefined ? <p role="status">Loading…</p> : !data ? <Button onClick={make} disabled={busy}><Brain className="h-4 w-4 mr-2" />{busy ? 'Thinking…' : 'Get ideas from the AI'}</Button> : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.map((l, i) => (
              <div key={i} className="flex flex-col p-4 border dark:border-gray-600 border-l-4 border-l-purple-500 dark:border-l-purple-500 rounded-lg">
                <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{l.title}</h3><Badge variant={levelColor(l.difficulty)} className="capitalize">{l.difficulty}</Badge></div>
                <p className="text-sm text-muted-foreground my-3">{l.description}</p>
                <Button onClick={() => start(l)} disabled={!!making} className="mt-auto bg-purple-700 hover:bg-purple-800 text-white">{making === l.title ? <><RefreshCw className="h-4 w-4 mr-2 animate-spin" />Making it…</> : <><Play className="h-4 w-4 mr-2" />Make this course</>}</Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

const LearningPath = ({ courses, currentCourse, onCourseSelect, onCreateCourse }: Props) => {
  if (!currentCourse) return <Card className={`${card} text-center`}><CardContent className="py-12"><TrendingUp className="h-16 w-16 mx-auto mb-4 text-gray-400" /><CardTitle className="text-xl mb-2">No courses yet</CardTitle><CardDescription>Create a course to see your progress here.</CardDescription></CardContent></Card>;

  // Started courses first, then new ones. Finished courses need nothing more.
  const others = courses.filter((c) => c.id !== currentCourse.id && progressOf(c) < 100).sort((a, b) => progressOf(b) - progressOf(a)).slice(0, 3);
  const stats: [string, string | number][] = [
    ['Courses created', courses.length], ['Average progress', `${Math.round(courses.reduce((n, c) => n + progressOf(c), 0) / courses.length)}%`],
    ['Lessons done', courses.flatMap((c) => c.modules).flatMap((m) => m.lessons).filter((l) => l.completed).length], ['Courses finished', courses.filter((c) => progressOf(c) === 100).length],
  ];

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-blue-700 to-green-700 text-white border-0">
        <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
          <div><CardTitle className="text-2xl">{currentCourse.title}</CardTitle><CardDescription className="text-white">Your progress in this course</CardDescription></div>
          <p className="text-3xl font-bold">{progressOf(currentCourse)}%</p>
        </CardHeader>
      </Card>

      <Suggestions key={currentCourse.id} course={currentCourse} onCreateCourse={onCreateCourse} />

      {others.length > 0 && (
        <Card className={card}>
          <CardHeader><CardTitle className="flex items-center gap-2 text-2xl"><Rocket className="h-6 w-6 text-green-600 dark:text-green-400" />Your other courses</CardTitle></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {others.map((c) => (
              <div key={c.id} className="flex flex-col gap-3 p-4 border dark:border-gray-600 rounded-lg">
                <h3 className="font-semibold">{c.title}</h3>
                <p className="text-sm text-muted-foreground first-letter:uppercase">{c.audience_level}, {c.duration}, {progressOf(c)}% done</p>
                <Progress value={progressOf(c)} className="h-2" aria-label="Progress" />
                <Button onClick={() => onCourseSelect(c.id)} className="mt-auto bg-green-700 hover:bg-green-800 text-white"><ArrowRight className="h-4 w-4 mr-2" />{progressOf(c) ? 'Continue' : 'Start'}</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className={card}>
        <CardHeader><CardTitle className="flex items-center gap-2 text-2xl"><Award className="h-6 w-6 text-orange-600 dark:text-orange-400" />All your learning</CardTitle></CardHeader>
        <CardContent className="grid gap-4 grid-cols-2 md:grid-cols-4 text-center">{stats.map(([name, n]) => <div key={name}><p className="text-3xl font-bold text-blue-700 dark:text-blue-300">{n}</p><p className="text-sm text-muted-foreground">{name}</p></div>)}</CardContent>
      </Card>
    </div>
  );
};

export default LearningPath;
