import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import type { Course, Lesson, NewCourse } from '@/lib/types';

export const useCourses = () => {
  const [courses, setCourses] = useState<Course[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();
  const userId = user?.id;

  const oops = useCallback((title: string, e: unknown) => toast({ title, description: messageOf(e), variant: 'destructive' }), [toast]);

  const refetch = useCallback(async () => {
    setIsLoading(true);
    setFailed(false);
    try {
      setCourses(await api<Course[]>('courses'));
    } catch (e) {
      setFailed(true);
      oops('Could not load your courses', e);
    } finally {
      setIsLoading(false);
    }
  }, [oops]);

  useEffect(() => {
    setCourses([]);
    if (userId) refetch();
  }, [userId, refetch]);

  const change = useCallback((id: string, next: Partial<Course>) => setCourses((all) => all.map((c) => (c.id === id ? { ...c, ...next } : c))), []);
  const changeLesson = useCallback((id: string, next: Partial<Lesson>) => setCourses((all) => all.map((c) => ({
    ...c, modules: c.modules.map((m) => ({ ...m, lessons: m.lessons.map((l) => (l.id === id ? { ...l, ...next } : l)) })),
  }))), []);

  /** Returns the new course, or nothing if it failed. The person has already been told why. */
  const createCourse = async (data: NewCourse): Promise<Course | undefined> => {
    try {
      const course = await api<Course>('courses', 'POST', data);
      setCourses((all) => [course, ...all]);
      toast({ title: 'Your course is ready', description: `“${course.title}” has ${course.modules.length} modules.` });
      return course;
    } catch (e) {
      oops('The course was not created', e);
    }
  };

  const deleteCourse = async (id: string) => {
    try {
      await api(`courses/${id}`, 'DELETE');
      setCourses((all) => all.filter((c) => c.id !== id));
      toast({ title: 'Course deleted' });
    } catch (e) {
      oops('The course was not deleted', e);
    }
  };

  const moveCourseToFolder = async (id: string, folder_id: string | null) => {
    try {
      await api(`courses/${id}`, 'PATCH', { folder_id });
      change(id, { folder_id });
      toast({ title: folder_id ? 'Course moved' : 'Course taken out of the folder' });
    } catch (e) {
      oops('The course was not moved', e);
    }
  };

  const setLessonDone = async (id: string, completed: boolean) => {
    try {
      await api(`lessons/${id}`, 'PATCH', { completed });
      changeLesson(id, { completed });
      return true;
    } catch (e) {
      oops('That was not saved', e);
      return false;
    }
  };

  return { courses, isLoading, failed, refetch, createCourse, deleteCourse, moveCourseToFolder, setLessonDone, change, changeLesson };
};
