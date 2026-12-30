import { useCallback, useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';
import type { Folder } from '@/lib/types';

export const useFolders = () => {
  const [folders, setFolders] = useState<Folder[]>([]);
  const { toast } = useToast();
  const oops = useCallback((title: string) => (e: unknown) => { toast({ title, description: messageOf(e), variant: 'destructive' }); }, [toast]);

  useEffect(() => { api<Folder[]>('folders').then(setFolders).catch(oops('Could not load your folders')); }, [oops]);

  return {
    folders,
    createFolder: (name: string, color: string) => api<Folder>('folders', 'POST', { name, color }).then((f) => {
      setFolders((all) => [f, ...all]);
      toast({ title: 'Folder created', description: `“${f.name}” is ready.` });
      return f;
    }).catch(oops('The folder was not created')),
    deleteFolder: (id: string) => api(`folders/${id}`, 'DELETE').then(() => {
      setFolders((all) => all.filter((f) => f.id !== id));
      toast({ title: 'Folder deleted', description: 'Its courses are still here, under Unorganized.' });
      return true;
    }).catch(oops('The folder was not deleted')),
  };
};
