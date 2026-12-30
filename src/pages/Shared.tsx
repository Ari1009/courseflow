import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Markdown from '@/components/Markdown';
import { api, messageOf } from '@/lib/api';
import { toMarkdown, type Course } from '@/lib/types';

/** A course someone chose to share. Reading it needs no account. */
const Shared = () => {
  const { id } = useParams();
  const [course, setCourse] = useState<Course>();
  const [failure, setFailure] = useState('');
  useEffect(() => { api<Course>(`shared/${id}`).then((c) => { setCourse(c); document.title = `${c.title} | CourseFlow`; }).catch((e) => setFailure(messageOf(e))); }, [id]);
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <header className="border-b dark:border-gray-700 p-4 text-center">Made with <Link to="/" className="font-bold underline">CourseFlow</Link></header>
      <main className="max-w-3xl mx-auto px-4 py-10">{course ? <Markdown>{toMarkdown(course)}</Markdown> : <p role="status">{failure || 'Loading…'}</p>}</main>
    </div>
  );
};

export default Shared;
