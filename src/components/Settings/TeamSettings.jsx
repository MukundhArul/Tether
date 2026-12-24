import React, { useState, useEffect, useCallback } from 'react';
import { Users, UserPlus, Shield, Loader2, Copy, CheckCircle, Trash2, Crown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabaseClient';

const ROLE_SUMMARIES = [
  {
    role: 'Owner',
    desc: 'Full control: manage roles, transfer ownership, delete organization, edit workspace & all records.',
  },
  {
    role: 'Admin',
    desc: 'Edit workspace info, generate/revoke invites, remove members, and edit or delete any lead/task.',
  },
  {
    role: 'Member',
    desc: 'View org records, create leads/tasks/templates, and edit created or assigned records. Delete only records they created.',
  },
];

export default function TeamSettings() {
  const { currentOrg, orgRole, user, refreshOrg } = useAuth();
  const [history,setHistory] = useState([]);
  const [members, setMembers] = useState([]);
  const [profilesById, setProfilesById] = useState({});
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generatingInvite, setGeneratingInvite] = useState(false);
  const [inviteRole, setInviteRole] = useState('member');
  const [copiedToken, setCopiedToken] = useState(null);
  const [updatingMemberId, setUpdatingMemberId] = useState(null);
  const [error, setError] = useState('');

  const canInvite = ['owner', 'admin'].includes(orgRole);
  const isOwner = orgRole === 'owner';

  const fetchTeamData = useCallback(async () => {
    if (!currentOrg?.id) return;
    setLoading(true);
    setError('');
    try {
      const membersPromise = supabase
        .from('organization_members')
        .select('*')
        .eq('org_id', currentOrg.id)
        .order('created_at', { ascending: true });

      const invitesPromise = canInvite
        ? supabase
          .from('invitations')
          .select('*')
          .eq('org_id', currentOrg.id)
          .order('created_at', { ascending: false })
        : Promise.resolve({ data: [] });

      const [membersRes, invitesRes] = await Promise.all([membersPromise, invitesPromise]);

      if (membersRes.error) throw membersRes.error;
      const memberRows = membersRes.data || [];
      setMembers(memberRows);

      const userIds = [...new Set(memberRows.map((m) => m.user_id).filter(Boolean))];
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, email, username')
          .in('id', userIds);

        const map = {};
        (profileRows || []).forEach((p) => {
          map[p.id] = p;
        });
        setProfilesById(map);
      } else {
        setProfilesById({});
      }

      if (invitesRes.data) {
        setInvitations(invitesRes.data.filter((inv) => (inv.uses_count ?? 0) < (inv.max_uses ?? 1)));
      }
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to load team details');
    } finally {
      setLoading(false);
    }
  }, [currentOrg?.id, canInvite]);

  useEffect(() => {
    if (currentOrg?.id) {
      fetchTeamData();
    }
  }, [currentOrg?.id, fetchTeamData]);

  const handleGenerateInvite = async () => {
    if (!canInvite) return;
    setGeneratingInvite(true);
    setError('');

    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0')).join('');

    try {
      const { data, error: insertError } = await supabase
        .from('invitations')
        .insert([{
          org_id: currentOrg.id,
          token,
          role: inviteRole,
          created_by: user.id
        }])
        .select()
        .single();

      if (insertError) throw insertError;
      setInvitations([data, ...invitations]);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to generate invite');
    } finally {
      setGeneratingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId) => {
    if (!canInvite) return;
    const { error: deleteError } = await supabase
      .from('invitations')
      .delete()
      .eq('id', inviteId)
      .eq('org_id', currentOrg.id).select('id').single();

    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    setInvitations((prev) => prev.filter((inv) => inv.id !== inviteId));
  };

  const handleRoleChange = async (memberId, nextRole) => {
    if (!isOwner) return;
    setError('');
    setUpdatingMemberId(memberId);
    try {
      const { error: updateError } = await supabase
        .from('organization_members')
        .update({ role: nextRole })
        .eq('id', memberId)
        .eq('org_id', currentOrg.id).select('id').single();

      if (updateError) {
        setError(updateError.message || 'Could not update role. Ensure the latest database schema is applied.');
        return;
      }
      setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, role: nextRole } : m)));
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleTransferOwnership = async (member, displayLabel) => {
    if (!isOwner || member.user_id === user.id || member.role === 'owner') return;
    if (!window.confirm(`Transfer workspace ownership to ${displayLabel}? Your role will become Admin.`)) {
      return;
    }
    setError('');
    setUpdatingMemberId(member.id);
    try {
      const { error: rpcError } = await supabase.rpc('transfer_organization_ownership', {
        target_org_id: currentOrg.id,
        new_owner_user_id: member.user_id,
      });
      if (rpcError) {
        setError(rpcError.message || 'Could not transfer ownership. Ensure the latest database schema is applied.');
        return;
      }
      await Promise.all([refreshOrg(), fetchTeamData()]);
    } finally {
      setUpdatingMemberId(null);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!canInvite || member.role === 'owner' || member.user_id === user.id) return;
    if (!window.confirm('Remove this member from the workspace?')) return;

    const { error: removeError } = await supabase
      .from('organization_members')
      .delete()
      .eq('id', member.id)
      .eq('org_id', currentOrg.id).select('id').single();

    if (removeError) {
      setError(removeError.message);
      return;
    }
    setMembers((prev) => prev.filter((m) => m.id !== member.id));
  };

  const copyToClipboard = (token) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="animate-spin text-primary-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap pb-4 border-b border-slate-100 dark:border-white/[0.06]">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users size={16} className="text-primary-500" />
            Team &amp; Members
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage members and invite codes for {currentOrg?.name}.
          </p>
        </div>
        <span className="px-2.5 py-1 bg-primary-50 dark:bg-primary-500/15 text-primary-700 dark:text-primary-300 rounded-lg text-[11px] font-semibold capitalize">
          Role: {orgRole}
        </span>
      </div>

      {canInvite && <details className="tether-panel p-4 text-xs" onToggle={async event=>{
        if (!event.currentTarget.open) return;
        const {data,error} = await supabase.from('workspace_history').select('*').eq('org_id',currentOrg.id).order('created_at',{ascending:false}).limit(50);
        if (error) setError(error.message);
        else setHistory(data);
      }}>
        <summary className="font-semibold cursor-pointer">Workspace history · latest 50 changes</summary>
        <ol className="mt-3 divide-y dark:divide-white/10 max-h-64 overflow-auto">
          {history.map(entry=><li key={entry.id} className="py-2 flex justify-between gap-3">
            <span>{profilesById[entry.actor]?.username || entry.actor?.slice(0,8) || 'System'} · {entry.operation.toLowerCase()} · {entry.entity.replaceAll('_',' ')} <code title={entry.record_id}>{entry.record_id.slice(-6)}</code></span>
            <time>{new Date(entry.created_at).toLocaleString()}</time>
          </li>)}
        </ol>
      </details>}
      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </div>
      )}

      {/* Role Permissions Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {ROLE_SUMMARIES.map((item) => (
          <div
            key={item.role}
            className="p-3 rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02]"
          >
            <p className="text-[11px] font-bold text-slate-900 dark:text-white">{item.role}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
        {members.map(member => {
          const profile = profilesById[member.user_id];
          const email = profile?.email || (member.user_id === user.id ? user.email : `Member (${member.user_id.slice(0, 8)})`);
          const label = profile?.username || email;

          return (
            <div
              key={member.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-primary-50 dark:bg-primary-500/15 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-xs flex-shrink-0">
                  {label.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {email}
                    {member.user_id === user.id && (
                      <span className="ml-2 text-[10px] bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                        You
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize flex items-center gap-1 mt-0.5">
                    {member.role === 'owner' && <Shield size={11} className="text-amber-500" />}
                    {member.role}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isOwner && member.user_id !== user.id && member.role !== 'owner' && (
                  <>
                    <select
                      value={member.role}
                      disabled={updatingMemberId === member.id}
                      onChange={(e) => handleRoleChange(member.id, e.target.value)}
                      className="h-8 px-2.5 text-xs tether-input disabled:opacity-50"
                      aria-label={`Role for ${email}`}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                    <button
                      type="button"
                      disabled={updatingMemberId === member.id}
                      onClick={() => handleTransferOwnership(member, email)}
                      className="h-8 px-2.5 rounded-lg border border-amber-300/70 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/10 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-50"
                      title="Make Owner (transfers ownership)"
                    >
                      <Crown size={12} />
                      <span className="hidden sm:inline">Make Owner</span>
                    </button>
                  </>
                )}
                {canInvite && member.role !== 'owner' && member.user_id !== user.id && (
                  <button
                    onClick={() => handleRemoveMember(member)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-lg transition-colors"
                    title="Remove member"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isOwner && members.length <= 1 && (
        <p className="text-[11px] text-slate-400">
          Invite teammates below first — once another user joins, you can promote or switch their role here.
        </p>
      )}

      {canInvite && (
        <div className="pt-5 border-t border-slate-100 dark:border-white/[0.06] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus size={16} className="text-primary-500" />
                Invite Members
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Generate single-use invite tokens.</p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="h-9 px-3 text-xs tether-input"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
              <button
                onClick={handleGenerateInvite}
                disabled={generatingInvite}
                className="px-4 h-9 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-semibold transition-colors flex items-center gap-2 disabled:opacity-60"
              >
                {generatingInvite ? <Loader2 size={14} className="animate-spin" /> : 'Generate Code'}
              </button>
            </div>
          </div>

          {invitations.length > 0 ? (
            <div className="space-y-2.5">
              {invitations.map(invite => (
                <div
                  key={invite.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between p-3.5 bg-primary-50/50 dark:bg-primary-500/10 rounded-xl border border-primary-200/60 dark:border-primary-500/20 gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      Invite Token
                      <span className="px-2 py-0.5 bg-white/80 dark:bg-white/10 text-[10px] rounded-md text-slate-700 dark:text-slate-200 capitalize">
                        {invite.role}
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Expires {new Date(invite.expires_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 bg-white dark:bg-[#080808] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10">
                      <code className="text-[11px] font-mono text-primary-600 dark:text-primary-400 select-all truncate max-w-[190px]">
                        {invite.token}
                      </code>
                      <button
                        onClick={() => copyToClipboard(invite.token)}
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors"
                        title="Copy invite code"
                      >
                        {copiedToken === invite.token ? <CheckCircle size={14} className="text-emerald-500" /> : <Copy size={14} />}
                      </button>
                    </div>
                    <button
                      onClick={() => handleRevokeInvite(invite.id)}
                      className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 rounded-xl transition-colors"
                      title="Revoke invite"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-5 text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/10 rounded-xl">
              No active invitations.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
