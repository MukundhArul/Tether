import React, { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { useWorkspaceRows } from '../lib/workspace';
import { supabase } from '../lib/supabaseClient';

const NotificationContext = createContext();

const PREF_BY_TYPE = {
  new_lead: 'newLead',
  lead_assigned: 'leadAssigned',
  task_assigned: 'leadAssigned',
  deal_closed: 'dealClosed',
};

function hydrateNotification(row) {
  return {
    id: row.id,
    orgId: row.org_id,
    recipientUserId: row.recipient_user_id ?? null,
    type: row.type,
    title: row.title,
    body: row.body || '',
    linkPath: row.link_path || '/',
    readAt: row.read_at || null,
    createdBy: row.created_by || null,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export function NotificationProvider({ children }) {
  const { currentOrg, user } = useAuth();
  const { notificationPrefs } = useTheme();
  const store = useWorkspaceRows('notifications', currentOrg.id);
  const notifications = store.rows.filter((row) => notificationPrefs?.[PREF_BY_TYPE[row.type]] !== false).map(
    hydrateNotification,
  );
  async function mark(id) {
    let query = supabase.from('notifications').update({ read_at: new Date().toISOString() })
      .eq('org_id', currentOrg.id).eq('recipient_user_id', user.id).is('read_at', null);
    if (id) query = query.eq('id', id);
    const { error } = await query;
    if (error) store.setSyncError(error.message);
    await store.refresh();
  }
  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount: notifications.filter((n) => !n.readAt).length,
        markAsRead: mark,
        markAllAsRead: () => mark(),
        syncError: store.syncError,
        clearSyncError: store.clearSyncError,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}
export const useNotifications = () => useContext(NotificationContext);
