import React, { createContext, useContext } from 'react';
import { useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { useWorkspaceRows } from '../lib/workspace';
import { supabase } from '../lib/supabaseClient';
import { calculateLeadScore } from '../lib/leadScoring';

const LeadsContext = createContext();

const SNAPSHOT_TABLE = 'lead_snapshots';

const statusActionLabels = {
  New: 'Lead Marked New',
  Contacted: 'Lead Contacted',
  'Demo/Help Scheduled': 'Demo/Help Scheduled',
  Negotiating: 'Negotiation Updated',
  Bought: 'Deal Closed',
  Lost: 'Lead Marked Lost',
  Archived: 'Lead Archived',
  Restored: 'Lead Restored',
};

function getTimestamp() {
  return new Date().toLocaleString('en-IN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function buildTimelineEvent(action, note) {
  return {
    date: getTimestamp(),
    createdAt: new Date().toISOString(),
    action,
    note,
  };
}

function buildLeadNote(noteText) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: noteText,
    date: getTimestamp(),
    createdAt: new Date().toISOString(),
  };
}

function normalizeLeadData(leadData) {
  return {
    name: (leadData.name || '').trim(),
    email: (leadData.email || '').trim(),
    phone: (leadData.phone || '').trim(),
    source: leadData.source || 'Website',
    serviceType: (leadData.serviceType || '').trim(),
    companyName: (leadData.companyName || '').trim(),
  };
}

function getNextLeadId(leads, existingIds) {
  const knownIds = existingIds ?? new Set(leads.map((lead) => Number(lead.id)).filter(Number.isFinite));
  let candidate = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  while (knownIds.has(candidate)) {
    candidate += 1;
  }
  knownIds.add(candidate);
  return candidate;
}

function normalizeLoadedLead(lead, index) {
  const numericId = Number(lead?.id);
  return {
    ...lead,
    id: Number.isFinite(numericId) ? numericId : index + 1,
    notes: Array.isArray(lead?.notes) ? lead.notes : [],
    timeline: Array.isArray(lead?.timeline) ? lead.timeline : [],
    archived: Boolean(lead?.archived),
    revenue: Number(lead?.revenue) || 0,
  };
}

function serializeLeadForSupabase(lead, userId, orgId) {
  return {
    id: Number(lead.id),
    user_id: lead.user_id || userId,
    org_id: lead.org_id || orgId,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    source: lead.source,
    status: lead.status,
    archived: Boolean(lead.archived),
    archived_at: lead.archivedAt ?? null,
    notes: Array.isArray(lead.notes) ? lead.notes : [],
    timeline: Array.isArray(lead.timeline) ? lead.timeline : [],
    lead_score: lead.leadScore ?? null,
    service_type: lead.serviceType ?? null,
    company_name: lead.companyName ?? null,
    date_added: lead.dateAdded ?? null,
    created_at: lead.createdAt ?? null,
    assignee_id: lead.assigneeId,
    revenue: Number(lead.revenue) || 0,
    invoice_url: lead.invoiceUrl ?? null,
    lost_reason: lead.lostReason ?? null,
    updated_at: new Date().toISOString(),
  };
}

function hydrateLeadFromSupabase(record, index) {
  return normalizeLoadedLead(
    {
      id: record.id,
      name: record.name,
      email: record.email,
      phone: record.phone,
      source: record.source,
      status: record.status,
      archived: record.archived,
      archivedAt: record.archived_at,
      notes: record.notes,
      timeline: record.timeline,
      leadScore: record.lead_score,
      serviceType: record.service_type || record.car_interest,
      companyName: record.company_name || record.budget,
      user_id: record.user_id,
      org_id: record.org_id,
      dateAdded: record.date_added,
      createdAt: record.created_at,
      assigneeId: record.assignee_id,
      closedAt: record.closed_at,
      revenue: record.revenue ?? 0,
      invoiceUrl: record.invoice_url,
      lostReason: record.lost_reason || null,
    },
    index ?? 0,
  );
}

export function LeadsProvider({ children }) {
  const { user, currentOrg, orgRole, orgMembers = [] } = useAuth();
  const { leadPrefs } = useTheme();
  const orgId = currentOrg.id;
  const store = useWorkspaceRows(SNAPSHOT_TABLE, orgId);
  const names = React.useMemo(() => new Map(orgMembers.map((m) => [m.userId, m.displayName])), [orgMembers]);
  const leads = React.useMemo(() =>
    store.rows.map((row) => ({
      ...hydrateLeadFromSupabase(row),
      assignedTo: row.assignee_id
        ? names.get(row.assignee_id) || 'Team member'
        : row.assigned_to && row.assigned_to !== 'Unassigned'
        ? 'Review: ' + row.assigned_to
        : 'Unassigned',
    })), [store.rows, names]);
  const canDelete = (lead) => ['admin', 'owner'].includes(orgRole) || lead.user_id === user.id;
  const canEdit = (lead) => canDelete(lead) || lead.assigneeId === user.id;

  function buildLead(data, ids) {
    const fields = normalizeLeadData(data);
    if (!fields.name || !fields.phone) return null;
    const assigned = data.assignedTo || (leadPrefs?.autoAssign === false ? null : user.id);
    return serializeLeadForSupabase(
      {
        ...fields,
        id: getNextLeadId(leads, ids),
        assigneeId: assigned === 'Unassigned' ? null : assigned,
        status: 'New',
        dateAdded: getTimestamp(),
        createdAt: new Date().toISOString(),
        revenue: Number(data.revenue) || 0,
        leadScore: leadPrefs?.leadScoring === false
          ? null
          : calculateLeadScore({ ...fields, revenue: data.revenue }),
        timeline: [buildTimelineEvent('Lead Created', 'New lead added')],
      },
      user.id,
      orgId,
    );
  }

  async function addLead(data) {
    const row = buildLead(data);
    return row && store.write('insert', row);
  }

  async function change(id, patch, action, note) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || !(patch ? canEdit(lead) : canDelete(lead))) {
      store.setSyncError('You do not have permission to change this lead.');
      return false;
    }
    const original = store.rows.find((row) => row.id === id);
    if (!patch) return store.write('delete', undefined, original);
    const timeline = [...lead.timeline, buildTimelineEvent(action, note)];
    return store.write('update', { ...patch, timeline }, original);
  }

  function updateLeadStatus(id, status, invoiceUrl = null, reason = null) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || lead.status === status) return false;
    const patch = { status, lost_reason: status === 'Lost' ? reason?.trim() || null : null };
    if (invoiceUrl) patch.invoice_url = invoiceUrl;
    return change(
      id,
      patch,
      statusActionLabels[status],
      'Status changed from ' + lead.status + ' to ' + status +
        (patch.lost_reason
          ? ' (Reason: ' + patch.lost_reason + ')'
          : invoiceUrl
          ? ' (Invoice Attached)'
          : ''),
    );
  }

  function updateLead(id, data) {
    const { name, email, phone, source, companyName, serviceType } = normalizeLeadData(data);
    const assignee = data.assignedTo && data.assignedTo !== 'Unassigned' ? data.assignedTo : null;
    return change(
      id,
      {
        name,
        email,
        phone,
        source,
        company_name: companyName,
        service_type: serviceType,
        assignee_id: assignee,
        revenue: Number(data.revenue) || 0,
        lead_score: leadPrefs?.leadScoring === false ? null : calculateLeadScore(data),
      },
      'Lead Updated',
      'Details updated · Owner: ' + (names.get(assignee) || 'Unassigned'),
    );
  }

  function addLeadNote(id, text) {
    const lead = leads.find((l) => l.id === id);
    if (!lead || !text.trim()) return null;
    return change(id, { notes: [buildLeadNote(text.trim()), ...lead.notes] }, 'Note Added', text.trim());
  }
  const archiveLead = (id) =>
    change(
      id,
      { archived: true, archived_at: new Date().toISOString() },
      'Lead Archived',
      'Moved out of active pipeline',
    );
  const restoreLead = (id) =>
    change(id, { archived: false, archived_at: null }, 'Lead Restored', 'Returned to active pipeline');
  const deleteLead = (id) => change(id, null);

  async function bulk(ids, action) {
    const failed = [];
    for (const id of ids) if (!await action(id)) failed.push(id);
    if (failed.length) {
      store.setSyncError(
        failed.length + ' of ' + ids.length + ' changes failed. Check permissions and retry selected rows.',
      );
    }
    return failed;
  }

  async function bulkImportLeads(data) {
    const ids = new Set(leads.map((l) => l.id));
    const records = data.map((d) => buildLead(d, ids)).filter(Boolean);
    if (!records.length) return 0;
    const { error } = await supabase.from(SNAPSHOT_TABLE).insert(records);
    if (error) {
      store.setSyncError(error.message);
      return 0;
    }
    await store.refresh();
    return records.length;
  }

  return (
    <LeadsContext.Provider
      value={{
        leads,
        isLoading: store.isLoading,
        syncError: store.syncError,
        clearSyncError: store.clearSyncError,
        addLead,
        updateLead,
        updateLeadStatus,
        addLeadNote,
        archiveLead,
        restoreLead,
        deleteLead,
        bulkUpdateStatus: (ids, status, reason) =>
          bulk(ids, (id) =>
            leads.some((l) => l.id === id && l.status === status) ||
            updateLeadStatus(id, status, null, reason)),
        bulkArchiveLeads: (ids) => bulk(ids, archiveLead),
        bulkDeleteLeads: (ids) => bulk(ids, deleteLead),
        bulkImportLeads,
      }}
    >
      {children}
    </LeadsContext.Provider>
  );
}

export const useLeads = () => useContext(LeadsContext);
