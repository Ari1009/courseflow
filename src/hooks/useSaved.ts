import { useEffect, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { api, messageOf } from '@/lib/api';

/** Something the AI makes once and the server keeps. It is only made again when asked, because AI answers are limited. */
export function useSaved<T>(path: string) {
  const [data, setData] = useState<T | null>();
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    let here = true;
    setData(undefined);
    api<T | null>(path).then((d) => here && setData(d)).catch((e) => { if (here) { setData(null); toast({ title: 'Could not load this', description: messageOf(e), variant: 'destructive' }); } });
    return () => { here = false; };
  }, [path, toast]);

  const make = async () => {
    setBusy(true);
    try {
      setData(await api<T>(path, 'POST'));
    } catch (e) {
      toast({ title: 'Nothing new this time', description: messageOf(e), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };
  return { data, setData, busy, make };
}
