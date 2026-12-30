import { useCallback, useEffect, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import type { Chat, Course, Lesson, Score } from '@/lib/types';
import { BarChart3, Brain, Lightbulb, MessageCircle, RefreshCw, Send, Target } from 'lucide-react';
import FeedbackCard from './FeedbackCard';
import Markdown from './Markdown';

const card = 'bg-white dark:bg-gray-800 shadow-lg border-0';
const day = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const percent = (s: Score) => Math.round((s.score / s.total_questions) * 100);
const average = (n: number[]) => Math.round(n.reduce((a, b) => a + b, 0) / n.length);

const AITutor = ({ course, lesson }: { course: Course; lesson: Lesson }) => {
  const [data, setData] = useState<{ scores: Score[]; chats: Chat[] }>();
  const [failure, setFailure] = useState('');
  const [message, setMessage] = useState('');
  const [asked, setAsked] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const load = useCallback(() => {
    setFailure('');
    return api<{ scores: Score[]; chats: Chat[] }>(`courses/${course.id}/tutor`).then(setData).catch((e) => setFailure(messageOf(e)));
  }, [course.id]);
  useEffect(() => { load(); }, [load]);
  // Scrolls only the chat box, not the whole page.
  useEffect(() => { const box = end.current?.parentElement; box?.scrollTo({ top: box.scrollHeight }); }, [data?.chats, asked]);

  const send = async () => {
    const text = message.trim();
    if (!text || asked) return;
    setAsked(text);
    setMessage('');
    try {
      const chat = await api<Chat>(`courses/${course.id}/tutor`, 'POST', { message: text, lesson_id: lesson.id });
      setData((d) => d && { ...d, chats: [...d.chats, chat] });
    } catch (e) {
      setMessage(text);
      toast({ title: 'Your tutor didn’t answer', description: messageOf(e), variant: 'destructive' });
    } finally {
      setAsked('');
    }
  };

  if (failure) return <Card className={card}><CardContent role="alert" className="p-8 text-center space-y-4"><p>{failure}</p><Button onClick={load}>Try again</Button></CardContent></Card>;
  if (!data) return <Card className={card}><CardContent role="status" className="p-8 text-center">Loading your tutor…</CardContent></Card>;

  const { scores, chats } = data;
  const sure = scores.flatMap((s) => s.confidence_level ?? []);
  const count = new Map<string, number>();
  scores.flatMap((s) => s.struggle_topics).forEach((t) => count.set(t, (count.get(t) ?? 0) + 1));
  const hard = [...count].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const change = scores.length > 1 ? percent(scores[0]) - percent(scores[1]) : undefined;
  const advice = scores.filter((s) => s.feedback).slice(0, 5);
  const none = <Card className={card}><CardContent className="p-8 text-center"><Brain className="h-12 w-12 mx-auto text-gray-400 mb-4" /><h3 className="text-lg font-medium mb-2">Nothing here yet</h3><p className="text-muted-foreground">Take a quiz and tell your coach how it felt. This page fills up from there.</p></CardContent></Card>;
  const stats: [string, string, number?][] = [
    ['Average score', scores.length ? `${average(scores.map(percent))}%` : '', scores.length ? average(scores.map(percent)) : 0],
    ['How sure you feel', sure.length ? `${average(sure)}/10` : 'Not said yet', sure.length ? average(sure) * 10 : 0],
    ['Quizzes taken', String(scores.length)],
    ['Compared with last quiz', change === undefined ? 'Take one more' : `${change > 0 ? '+' : ''}${change}%`],
  ];

  return (
    <div className="space-y-6">
      <Card className="bg-gradient-to-r from-purple-700 to-blue-700 text-white border-0">
        <CardHeader><CardTitle className="text-2xl flex items-center gap-2"><Brain className="h-6 w-6" />AI Learning Tutor</CardTitle><CardDescription className="text-white">It knows this course, the lesson you have open and how your quizzes went.</CardDescription></CardHeader>
      </Card>
      <Tabs defaultValue="chat">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="chat" className="gap-2"><MessageCircle className="h-4 w-4 max-sm:hidden" />AI Chat</TabsTrigger>
          <TabsTrigger value="analytics" className="gap-2"><BarChart3 className="h-4 w-4 max-sm:hidden" />Your Scores</TabsTrigger>
          <TabsTrigger value="tips" className="gap-2"><Lightbulb className="h-4 w-4 max-sm:hidden" />Your Advice</TabsTrigger>
        </TabsList>

        <TabsContent value="chat">
          <Card className={card}>
            <CardContent className="p-4 sm:p-6 flex flex-col h-[32rem]">
              <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-1" aria-live="polite">
                {!chats.length && !asked && <div className="text-center text-muted-foreground py-12"><MessageCircle className="h-12 w-12 mx-auto mb-2 opacity-50" /><p>Ask anything about “{lesson.lesson_title}” or the course.</p></div>}
                {chats.map((c) => (
                  <div key={c.id} className="space-y-2">
                    <p className="bg-blue-600 text-white p-3 rounded-lg ml-8 sm:ml-24 whitespace-pre-wrap break-words">{c.message}</p>
                    <div className="bg-gray-100 dark:bg-gray-700 p-3 rounded-lg mr-4 sm:mr-24"><Markdown className="prose-sm">{c.response}</Markdown></div>
                  </div>
                ))}
                {asked && <><p className="bg-blue-600 text-white p-3 rounded-lg ml-8 sm:ml-24 whitespace-pre-wrap break-words">{asked}</p><p className="text-muted-foreground animate-pulse">Your tutor is thinking…</p></>}
                <div ref={end} />
              </div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); send(); }}>
                <Input value={message} maxLength={2000} aria-label="Your question" onChange={(e) => setMessage(e.target.value)} placeholder="Ask your tutor" />
                <Button type="submit" aria-label="Send" disabled={!!asked || !message.trim()}><Send className="h-4 w-4" /></Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          <div className="flex justify-end"><Button variant="outline" size="sm" onClick={load}><RefreshCw className="h-4 w-4 mr-2" />Refresh</Button></div>
          {!scores.length ? none : (
            <>
              <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
                {stats.map(([name, value, bar]) => <Card key={name} className={card}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{name}</p><p className="text-2xl font-bold my-1">{value}</p>{bar !== undefined && <Progress value={bar} className="h-2" aria-label={name} />}</CardContent></Card>)}
              </div>
              <Card className={card}>
                <CardHeader><CardTitle>Recent quizzes</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  {scores.slice(0, 8).map((s) => (
                    <div key={s.id} className="flex items-center justify-between gap-4 p-3 border dark:border-gray-600 rounded-lg">
                      <div><p className="font-medium">{s.lesson_title}</p><p className="text-sm text-muted-foreground">{day(s.completed_at)}</p></div>
                      <div className="text-right shrink-0"><p className="font-bold text-lg">{s.score}/{s.total_questions}</p>{s.confidence_level && <p className="text-sm text-muted-foreground">Felt {s.confidence_level}/10 sure</p>}</div>
                    </div>
                  ))}
                </CardContent>
              </Card>
              {hard.length > 0 && <Card className={card}><CardHeader><CardTitle className="flex items-center gap-2"><Target className="h-5 w-5" />What you find hard</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2">{hard.map(([t, n]) => <Badge key={t} variant="secondary" className="px-3 py-1">{t}{n > 1 && ` (${n} times)`}</Badge>)}</CardContent></Card>}
            </>
          )}
        </TabsContent>

        <TabsContent value="tips" className="space-y-6">
          {!advice.length ? none : advice.map((s) => <Card key={s.id} className={card}><CardHeader><CardTitle className="text-lg">{s.lesson_title}</CardTitle><CardDescription>{day(s.completed_at)}, {s.score} of {s.total_questions} right</CardDescription></CardHeader><CardContent><FeedbackCard feedback={s.feedback!} /></CardContent></Card>)}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AITutor;
