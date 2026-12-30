import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { useSaved } from '@/hooks/useSaved';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import { levelColor, type Course, type Roadmap } from '@/lib/types';
import { Briefcase, Clock, Code, ExternalLink, RefreshCw, Rocket } from 'lucide-react';

const card = 'bg-white dark:bg-gray-800 shadow-lg border-0';

const LearningRoadmap = ({ course }: { course: Course }) => {
  const { data, setData, busy, make } = useSaved<Roadmap>(`courses/${course.id}/roadmap`);
  const { toast } = useToast();

  const tick = async (project: number, task: number, done: boolean) => {
    const set = (value: boolean) => setData((d) => d && { ...d, projects: d.projects.map((p, i) => (i !== project ? p : { ...p, tasks: p.tasks.map((t, j) => (j !== task ? t : { ...t, done: value })) })) });
    set(done);
    try {
      await api(`courses/${course.id}/roadmap`, 'PATCH', { project, task, done });
    } catch (e) {
      set(!done);
      toast({ title: 'That was not saved', description: messageOf(e), variant: 'destructive' });
    }
  };
  const started = data?.projects.some((p) => p.tasks.some((t) => t.done));

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-orange-700 to-red-700 text-white border-0">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-4 space-y-0">
          <div><CardTitle className="text-2xl flex items-center gap-2"><Rocket className="h-6 w-6" />After this course</CardTitle><CardDescription className="text-white">Projects to build and kinds of work to look for</CardDescription></div>
          {data !== undefined && <Button variant="secondary" disabled={busy} onClick={() => (!started || confirm('New ideas replace these projects and the tasks you ticked. Go on?')) && make()}><RefreshCw className={`h-4 w-4 mr-2 ${busy ? 'animate-spin' : ''}`} />{busy ? 'Thinking…' : data ? 'New ideas' : 'Make my roadmap'}</Button>}
        </CardHeader>
      </Card>

      {data === undefined && <p role="status">Loading…</p>}
      {data === null && <Card className={card}><CardContent className="p-8 text-center text-muted-foreground">Press “Make my roadmap” and the AI will suggest projects and work that fit {course.title}.</CardContent></Card>}
      {data && (
        <>
          <Card className={card}>
            <CardHeader><CardTitle className="flex items-center gap-2 text-2xl"><Code className="h-6 w-6 text-purple-600 dark:text-purple-400" />Projects to build</CardTitle></CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-3 items-start">
              {data.projects.map((p, i) => {
                const done = p.tasks.filter((t) => t.done).length;
                return (
                  <section key={i} className="p-4 border dark:border-gray-600 rounded-lg space-y-3">
                    <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{p.title}</h3><Badge variant={levelColor(p.difficulty)} className="capitalize">{p.difficulty}</Badge></div>
                    <p className="text-sm text-muted-foreground">{p.description}</p>
                    <p className="text-sm flex items-center gap-1"><Clock className="h-4 w-4" />{p.duration}</p>
                    <Progress value={(done / p.tasks.length) * 100} className="h-2" aria-label="Tasks done" />
                    <p className="text-sm font-medium">{done === p.tasks.length ? 'Finished! Show it to someone.' : `${done} of ${p.tasks.length} tasks done`}</p>
                    <ul className="space-y-1">
                      {p.tasks.map((t, j) => (
                        <li key={j}><label className="flex items-start gap-3 p-2 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700">
                          <Checkbox checked={t.done} onCheckedChange={(on) => tick(i, j, on === true)} className="mt-0.5" />
                          <span className={`text-sm ${t.done ? 'line-through text-muted-foreground' : ''}`}>{t.text}</span>
                        </label></li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </CardContent>
          </Card>
          <Card className={card}>
            <CardHeader><CardTitle className="flex items-center gap-2 text-2xl"><Briefcase className="h-6 w-6 text-green-600 dark:text-green-400" />Work that uses this</CardTitle><CardDescription>Kinds of work, not real openings. The button searches for real ones.</CardDescription></CardHeader>
            <CardContent className="grid gap-4 lg:grid-cols-3">
              {data.careers.map((c, i) => (
                <section key={i} className="flex flex-col gap-3 p-4 border dark:border-gray-600 rounded-lg">
                  <div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{c.title}</h3><Badge variant="outline">{c.kind}</Badge></div>
                  <p className="text-sm text-muted-foreground">{c.description}</p>
                  <ul className="list-disc pl-5 text-sm space-y-1">{c.needs.map((n, j) => <li key={j}>{n}</li>)}</ul>
                  <Button asChild variant="outline" className="mt-auto"><a href={c.url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4 mr-2" />Search on {c.kind === 'Freelance' ? 'Upwork' : 'LinkedIn'}</a></Button>
                </section>
              ))}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default LearningRoadmap;
