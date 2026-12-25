import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useWorkspaceRows } from '../lib/workspace';
import { authorizeGmail } from '../lib/gmail';
import { deliver } from '../lib/delivery';
import { supabase } from '../lib/supabaseClient';

const EmailContext = createContext();

export const useEmail = () => {
  const context = useContext(EmailContext);
  if (!context) {
    throw new Error('useEmail must be used within EmailProvider');
  }
  return context;
};

const gmailMode = import.meta.env.VITE_EMAIL_DELIVERY === 'gmail';
const googleId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const live = gmailMode || import.meta.env.VITE_EMAIL_DELIVERY === 'live';
const nextId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);

export function EmailProvider({ children }) {
  const { currentOrg, user } = useAuth();
  const orgId = currentOrg.id;
  const templates = useWorkspaceRows('email_templates', orgId);
  const history = useWorkspaceRows('email_logs', orgId, 'sent_at');
  const pending = useRef(new Map());
  const [connection, setConnection] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!connection) return;
    const timer = setTimeout(() => {
      setConnection(null);
      setError('Gmail authorization expired. Reconnect to send.');
    }, connection.expiresAt - Date.now());
    return () => clearTimeout(timer);
  }, [connection]);
  async function connect() {
    setBusy(true);
    setError('');
    try {
      setConnection(await authorizeGmail(googleId));
    } catch (err) {
      setError(err.message || 'Gmail connection failed.');
    } finally {
      setBusy(false);
    }
  }
  function disconnect() {
    setConnection(null);
    setError('');
    if (connection) window.google.accounts.oauth2.revoke(connection.token, () => {});
  }
  const gmail = gmailMode ? {
    configured: Boolean(googleId), address: connection?.address, busy, error, connect, disconnect,
  } : null;
  const emailLogs = history.rows.map((row) => ({
    ...row,
    leadId: row.lead_id,
    leadName: row.lead_name,
    to: row.recipient_email,
    templateId: row.template_id,
    sentAt: row.sent_at,
    openedAt: row.opened_at,
  }));
  const getTemplate = (id) => templates.rows.find((t) => t.id === id);
  const addTemplate = (data) =>
    templates.write('insert', { ...data, id: nextId(), user_id: user.id, org_id: orgId });
  const updateTemplate = (id, data) => getTemplate(id) && templates.write('update', data, getTemplate(id));
  const deleteTemplate = (id) => getTemplate(id) && templates.write('delete', undefined, getTemplate(id));

  async function queueBulkEmails(emails) {
    if (gmailMode && (!connection || connection.expiresAt <= Date.now())) {
      throw new Error('Connect Gmail before sending.');
    }
    const batch = emails.map(({ leadId, leadName, to, subject, body, templateId }) => {
      const key = JSON.stringify([connection?.address, leadId, to, subject, body]);
      if (!pending.current.has(key)) pending.current.set(key, crypto.randomUUID());
      return {
        key,
        requestId: pending.current.get(key),
        leadId,
        leadName,
        to: to.trim(),
        subject,
        body,
        templateId,
      };
    });
    let logs;
    if (!live) {
      const base = nextId();
      const { error } = await supabase.from('email_logs').insert(batch.map((item, i) => ({
        id: base + i,
        org_id: orgId,
        user_id: user.id,
        lead_id: item.leadId,
        lead_name: item.leadName,
        recipient_email: item.to,
        subject: item.subject,
        body: item.body,
        template_id: item.templateId || null,
        status: 'logged',
      })));
      if (error) throw error;
      logs = batch.map((item) => ({ ...item, status: 'logged' }));
    } else {
      logs = await deliver(
        batch,
        (items) =>
          supabase.functions.invoke('send-email', {
            body: {
              orgId,
              ...(gmailMode ? {
                provider: 'gmail', googleToken: connection.token, sender: connection.address,
              } : {}),
              emails: items.map(({ requestId, leadId, to, subject, body }) => ({
                requestId,
                leadId,
                to,
                subject,
                body,
              })),
            },
          }).then(result => {
            if (gmailMode && result.error?.context?.status === 401) {
              setConnection(null);
              setError('Reconnect Gmail to continue.');
            }
            return result;
          }),
      );
    }
    const count = (status) => logs.filter((l) => l.status === status).length;
    const complete = !count('unknown') && !count('failed') && !count('skipped');
    for (const item of logs) {
      if (complete || item.status === 'failed') pending.current.delete(item.key);
    }
    await history.refresh();
    return {
      logs,
      deliveryMode: live ? 'edge' : 'log',
      sentCount: count('accepted'),
      skippedCount: count('skipped'),
      failedCount: count('failed'),
      unknownCount: count('unknown'),
    };
  }
  async function checkDelivery(lookup) {
    const { data, error } = await supabase.functions.invoke('send-email', { body: { orgId, lookup } });
    if (error || !data?.event) {
      history.setSyncError('Delivery check failed. Confirm provider access and try again.');
    } else await history.refresh();
  }
  async function sendEmail(email) {
    const result = await queueBulkEmails([email]);
    if (result.skippedCount) throw new Error('Sending paused. Message skipped.');
    if (result.failedCount) throw new Error('Email rejected. Check the contact and sending limits.');
    if (result.unknownCount) {
      throw new Error('Delivery unconfirmed. Check email history and the provider before resending.');
    }
    return { ...result.logs[0], deliveryMode: result.deliveryMode };
  }
  const getEmailStats = () => ({
    total: emailLogs.length,
    accepted: emailLogs.filter((l) => l.status === 'accepted').length,
    failed: emailLogs.filter((l) => l.status === 'failed').length,
    unknown: emailLogs.filter((l) => l.status === 'unknown').length,
  });
  return (
    <EmailContext.Provider
      value={{
        templates: templates.rows,
        getTemplate,
        addTemplate,
        updateTemplate,
        deleteTemplate,
        live,
        gmail,
        checkDelivery,
        emailLogs,
        queueBulkEmails,
        sendEmail,
        getEmailStats,
        getLeadEmailHistory: (id) => emailLogs.filter((l) => l.leadId === id),
        syncError: templates.syncError || history.syncError,
        clearSyncError: () => {
          templates.clearSyncError();
          history.clearSyncError();
        },
      }}
    >
      {children}
    </EmailContext.Provider>
  );
}
