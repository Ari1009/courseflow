import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import type { Lesson } from '@/lib/types';
import { Award, Brain, CheckCircle, XCircle } from 'lucide-react';

export interface Result { id: string; score: number; total_questions: number }
interface Props { lesson: Lesson; onClose: () => void; onSaved: () => void; onContinue: (result: Result) => void }

const QuizModal = ({ lesson, onClose, onSaved, onContinue }: Props) => {
  const [at, setAt] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [result, setResult] = useState<Result>();
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const question = lesson.quiz[at];
  const chosen = answers[at];
  const last = at === lesson.quiz.length - 1;

  const finish = async () => {
    setSaving(true);
    try {
      setResult(await api<Result>(`lessons/${lesson.id}/quiz`, 'POST', { answers }));
      onSaved();
    } catch (e) {
      toast({ title: 'Your score was not saved', description: messageOf(e), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const percent = result ? Math.round((result.score / result.total_questions) * 100) : 0;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6 text-left"><Brain className="h-5 w-5 shrink-0 text-blue-600" />Quiz: {lesson.lesson_title}</DialogTitle>
          <DialogDescription className="text-left">{result ? 'Here is how it went.' : `Question ${at + 1} of ${lesson.quiz.length}`}</DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-5">
            <Progress value={((at + (chosen ? 1 : 0)) / lesson.quiz.length) * 100} className="h-2" />
            <h3 className="text-lg font-medium">{question.question}</h3>
            <div className="space-y-3">
              {question.options.map((option, i) => {
                const right = option === question.answer, mine = option === chosen;
                const look = !chosen ? 'border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'
                  : right ? 'border-green-600 bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100'
                    : mine ? 'border-red-500 bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100' : 'border-gray-200 dark:border-gray-700 opacity-60';
                return (
                  <button key={i} disabled={!!chosen} onClick={() => setAnswers([...answers, option])} className={`w-full flex items-center gap-3 p-4 text-left border-2 rounded-lg transition-colors ${look}`}>
                    <span className="shrink-0 w-7 h-7 grid place-items-center rounded-full bg-black/10 dark:bg-white/10 text-sm font-medium">{String.fromCharCode(65 + i)}</span>
                    <span className="flex-1">{option}</span>
                    {chosen && right && <CheckCircle className="h-5 w-5 shrink-0" />}
                    {mine && !right && <XCircle className="h-5 w-5 shrink-0" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-4 min-h-10">
              <p role="status" className="font-medium">{chosen && (chosen === question.answer ? 'Correct!' : 'Not quite. The right answer is in green.')}</p>
              {last ? <Button onClick={finish} disabled={!chosen || saving} className="bg-green-700 hover:bg-green-800 text-white">{saving ? 'Saving…' : 'Finish Quiz'}</Button>
                : <Button onClick={() => setAt(at + 1)} disabled={!chosen}>Next</Button>}
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="text-center">
              <Award className="h-14 w-14 mx-auto text-yellow-500 mb-2" />
              <h3 className="text-2xl font-bold">{percent >= 80 ? 'Excellent work!' : percent >= 50 ? 'Good effort!' : 'Worth another look'}</h3>
              <p className="text-lg text-muted-foreground">You got {result.score} of {result.total_questions} right ({percent}%)</p>
            </div>
            <ul className="space-y-3">
              {lesson.quiz.map((q, i) => (
                <li key={i} className="flex gap-3 p-3 border rounded-lg">
                  {answers[i] === q.answer ? <CheckCircle className="h-5 w-5 mt-0.5 shrink-0 text-green-600" /> : <XCircle className="h-5 w-5 mt-0.5 shrink-0 text-red-600" />}
                  <div className="text-sm space-y-1">
                    <p className="font-medium">{q.question}</p>
                    {answers[i] !== q.answer && <p className="text-red-700 dark:text-red-300">You said: {answers[i]}</p>}
                    <p className="text-green-800 dark:text-green-300">Answer: {q.answer}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Button onClick={() => onContinue(result)} className="w-full">Continue</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default QuizModal;
