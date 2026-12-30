import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import type { Feedback, Lesson } from '@/lib/types';
import { Brain } from 'lucide-react';
import FeedbackCard from './FeedbackCard';
import type { Result } from './QuizModal';

interface Props { lesson: Lesson; result: Result; hasNext: boolean; onClose: () => void; onNext: () => void }

/** One list of topics to tick, with room to add your own. */
const Topics = ({ title, options, picked, onChange }: { title: string; options: string[]; picked: string[]; onChange: (t: string[]) => void }) => {
  const [own, setOwn] = useState('');
  const all = [...new Set([...options, ...picked])];
  const add = () => {
    const t = own.trim();
    if (t && !picked.includes(t)) onChange([...picked, t]);
    setOwn('');
  };
  return (
    <fieldset className="space-y-2">
      <legend className="font-medium mb-2">{title}</legend>
      <div className="flex flex-wrap gap-2">
        {all.map((t) => (
          <button type="button" key={t} aria-pressed={picked.includes(t)} onClick={() => onChange(picked.includes(t) ? picked.filter((x) => x !== t) : [...picked, t])}
            className={`px-3 py-2 text-sm text-left border rounded-lg transition-colors ${picked.includes(t) ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>{t}</button>
        ))}
      </div>
      <div className="flex gap-2">
        <Input value={own} maxLength={80} aria-label={`${title} Add your own`} placeholder="Add your own" onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button type="button" variant="outline" onClick={add}>Add</Button>
      </div>
    </fieldset>
  );
};

const ModuleCheckpoint = ({ lesson, result, hasNext, onClose, onNext }: Props) => {
  const [confidence, setConfidence] = useState([6]);
  const [struggled, setStruggled] = useState<string[]>([]);
  const [understood, setUnderstood] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<Feedback>();
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const options = lesson.objectives.map((o) => o.slice(0, 80));

  const send = async () => {
    setBusy(true);
    try {
      setFeedback(await api<Feedback>(`scores/${result.id}/feedback`, 'POST', { confidence: confidence[0], struggled, understood, notes }));
    } catch (e) {
      toast({ title: 'No feedback yet', description: `${messageOf(e)} Your answers are kept, so you can also go on.`, variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 pr-6 text-left"><Brain className="h-5 w-5 shrink-0 text-blue-600" />{feedback ? 'Your AI coach says' : 'How did that feel?'}</DialogTitle>
          <DialogDescription className="text-left">{feedback ? `About ${lesson.lesson_title}` : 'Your answers change how the next lessons are written.'}</DialogDescription>
        </DialogHeader>
        {feedback ? (
          <div className="space-y-6">
            <FeedbackCard feedback={feedback} />
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="outline" onClick={onClose}>Back to this lesson</Button>
              {hasNext && <Button onClick={onNext}>Next lesson</Button>}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="space-y-3">
              <Label id="sure">How sure do you feel? <b>{confidence[0]}/10</b></Label>
              <Slider aria-labelledby="sure" value={confidence} onValueChange={setConfidence} min={1} max={10} step={1} />
            </div>
            <Topics title="What was hard?" options={options} picked={struggled} onChange={setStruggled} />
            <Topics title="What did you understand well?" options={options} picked={understood} onChange={setUnderstood} />
            <div className="space-y-2">
              <Label htmlFor="notes">Anything else? (optional)</Label>
              <Textarea id="notes" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="A question, or something you want more practice with" />
            </div>
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="outline" onClick={hasNext ? onNext : onClose}>Skip</Button>
              <Button onClick={send} disabled={busy}>{busy ? 'Reading your answers…' : 'Save and get AI feedback'}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default ModuleCheckpoint;
