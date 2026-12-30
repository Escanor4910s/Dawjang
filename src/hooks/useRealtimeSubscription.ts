import { useEffect, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { RealtimeChannel } from '@supabase/supabase-js';

interface UseRealtimeSubscriptionProps {
  table: string;
  event?: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
  onUpdate: () => void;
  onInsert?: () => void;
  onDelete?: () => void;
  filter?: string;
}

export const useRealtimeSubscription = ({
  table,
  event = '*',
  onUpdate,
  onInsert,
  onDelete,
  filter,
}: UseRealtimeSubscriptionProps) => {
  const callbacksRef = useRef({ onUpdate, onInsert, onDelete });
  callbacksRef.current = { onUpdate, onInsert, onDelete };

  useEffect(() => {
    let active = true;
    let channel: RealtimeChannel | null = null;

    const setupSubscription = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user ?? null;
      if (!user || !active) return;

      channel = supabase
        .channel(`${table}-changes-${user.id}`)
        .on(
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          'postgres_changes' as any,
          {
            event,
            schema: 'public',
            table,
            filter: filter || `user_id=eq.${user.id}`,
          },
          (payload: { eventType?: string }) => {
            const { onInsert: ins, onDelete: del, onUpdate: upd } = callbacksRef.current;
            if (payload?.eventType === 'INSERT' && ins) {
              ins();
            } else if (payload?.eventType === 'DELETE' && del) {
              del();
            } else {
              upd();
            }
          }
        )
        .subscribe();
    };

    void setupSubscription();

    return () => {
      active = false;
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [table, event, filter]);
};
