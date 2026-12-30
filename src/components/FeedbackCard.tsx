import type { Feedback } from '@/lib/types';
import { CheckCircle, Target } from 'lucide-react';

const FeedbackCard = ({ feedback }: { feedback: Feedback }) => (
  <div className="space-y-4">
    <p className="p-4 border-l-4 border-blue-500 bg-blue-50 text-blue-950 dark:bg-blue-950 dark:text-blue-100">{feedback.summary}</p>
    {feedback.focus.length > 0 && (
      <div>
        <h4 className="font-medium mb-2 flex items-center gap-2"><Target className="h-4 w-4 text-orange-600" />Look at again</h4>
        <ul className="list-disc pl-6 space-y-1 text-sm">{feedback.focus.map((f, i) => <li key={i}>{f}</li>)}</ul>
      </div>
    )}
    <div>
      <h4 className="font-medium mb-2 flex items-center gap-2"><CheckCircle className="h-4 w-4 text-green-600" />Do next</h4>
      <ul className="list-disc pl-6 space-y-1 text-sm">{feedback.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>
    </div>
    <p className={`p-3 rounded-lg font-medium ${feedback.ready ? 'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-100' : 'bg-yellow-100 text-yellow-900 dark:bg-yellow-950 dark:text-yellow-100'}`}>
      {feedback.ready ? 'You’re ready for the next lesson.' : 'It’s worth going over this lesson once more before you move on.'}
    </p>
  </div>
);

export default FeedbackCard;
