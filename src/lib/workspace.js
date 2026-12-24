import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient';

export async function readPages(query) {
  const rows = [];
  for (;;) {
    const { data, error, count } = await query(rows.length, rows.length + 499);
    if (error) throw error;
    rows.push(...data);
    if (!data.length || (count != null && rows.length >= count)) return rows;
  }
}

export function useWorkspaceRows(table, orgId, order = 'created_at') {
  const [rows, setRows] = useState([]);
  const [isLoading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState(null);
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++generation.current;
    try {
      const result = await readPages((start, end) =>
        supabase.from(table)
          .select('*', { count: 'exact' }).eq('org_id', orgId)
          .order(order, { ascending: false }).order('id').range(start, end)
      );
      if (generation.current === id) setRows(result);
    } catch (error) {
      if (generation.current === id) setSyncError(error.message);
    } finally {
      if (generation.current === id) setLoading(false);
    }
  }, [table, orgId, order]);

  useEffect(() => {
    if (!orgId) return;
    const invalidate = () => {
      generation.current++;
    };
    refresh();
    let timer;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 200);
    };
    const channel = supabase.channel(table + ':' + orgId);
    for (const event of ['INSERT', 'UPDATE']) {
      channel.on(
        'postgres_changes',
        { schema: 'public', table, event, filter: 'org_id=eq.' + orgId },
        schedule,
      );
    }
    // DELETE payloads may only contain the primary key.
    channel.on('postgres_changes', { schema: 'public', table, event: 'DELETE' }, ({ old }) => {
      setRows((prev) => prev.filter((row) => row.id !== old.id));
      schedule();
    }).subscribe((status) => {
      if (status === 'SUBSCRIBED') schedule();
    });
    window.addEventListener('focus', schedule);
    return () => {
      invalidate();
      clearTimeout(timer);
      window.removeEventListener('focus', schedule);
      supabase.removeChannel(channel);
    };
  }, [orgId, refresh, table]);

  async function write(operation, values, original) {
    try {
      let query = supabase.from(table)[operation](values);
      if (original) {
        query = query.eq('id', original.id).eq('org_id', orgId);
        if (original.updated_at) query = query.eq('updated_at', original.updated_at);
      }
      const { data, error } = await query.select().single();
      if (error) throw error;
      // An earlier fetch may finish after this confirmed write.
      generation.current++;
      setLoading(false);
      setRows((prev) => {
        if (operation === 'delete') return prev.filter((r) => r.id !== data.id);
        return prev.some((r) => r.id === data.id)
          ? prev.map((r) => r.id === data.id ? data : r)
          : [data, ...prev];
      });
      if (isLoading) await refresh();
      return data;
    } catch (error) {
      setSyncError(
        error.code === 'PGRST116'
          ? 'Record changed or access denied. Review the refreshed record and retry.'
          : error.message,
      );
      await refresh();
      return null;
    }
  }
  return {
    rows,
    write,
    refresh,
    isLoading,
    syncError,
    setSyncError,
    clearSyncError: () => setSyncError(null),
  };
}
