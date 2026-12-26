import { workspaceDisplay, currencies } from '../lib/workspaceDisplay';
import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';
import TeamSettings from './Settings/TeamSettings';
import {
  Bell, Palette, Database, Check, Users, Sun, Moon, Monitor,
  ShieldCheck, KeyRound, Building2, Loader2, Trash2, LogOut
} from 'lucide-react';

const FONT_PREVIEWS = [
  { id: 'geist', label: 'Geist', desc: 'Default workspace font', sampleStyle: "'Geist Variable', system-ui, sans-serif", specimen: 'Aa · $42,500' },
  { id: 'inter', label: 'Inter', desc: 'Clean neutral UI sans', sampleStyle: "'Inter Variable', system-ui, sans-serif", specimen: 'Aa · $42,500' },
  { id: 'spaceGrotesk', label: 'Space Grotesk', desc: 'Sharp geometric tech', sampleStyle: "'Space Grotesk Variable', system-ui, sans-serif", specimen: 'Aa · $42,500' },
  { id: 'lora', label: 'Lora', desc: 'Warm editorial serif', sampleStyle: "'Lora Variable', Georgia, serif", specimen: 'Aa · $42,500' },
  { id: 'geistMono', label: 'Geist Mono', desc: 'Crisp technical mono', sampleStyle: "'Geist Mono Variable', ui-monospace, monospace", specimen: 'Aa · $42,500' },
];

const ACCENTS = [
  { id: 'blue', label: 'Blue', hex: '#2563eb' },
  { id: 'indigo', label: 'Indigo', hex: '#4f46e5' },
  { id: 'green', label: 'Emerald', hex: '#0f6c59' },
  { id: 'red', label: 'Rose', hex: '#e11d48' },
];

function SettingsPage() {
  const [activeTab, setActiveTab] = useState('display');
  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saved'
  const saveTimerRef = useRef(null);

  const { user, currentOrg, orgRole, refreshOrg, updatePassword, deleteOrganization, leaveOrganization } = useAuth();
  const {
    color, setColor,
    font, setFont,
    themeMode, setThemeMode,
    compactMode, setCompactMode,
    rowsPerPage, setRowsPerPage,
    notificationPrefs, setNotificationPrefs,
    leadPrefs, setLeadPrefs,
    saveRemotePreferences,
  } = useTheme();

  // Account & Workspace form state
  const [username, setUsername] = useState(user?.user_metadata?.username || user?.email?.split('@')[0] || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState(null);

  const [orgName, setOrgName] = useState(currentOrg?.name || '');
  const [orgIndustry, setOrgIndustry] = useState(currentOrg?.industry || '');
  const [currency,setCurrency] = useState(workspaceDisplay(currentOrg).currency);
  const [labels,setLabels] = useState(currentOrg?.stage_labels || {});
  const [orgSaving, setOrgSaving] = useState(false);
  const [orgFeedback, setOrgFeedback] = useState(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState(null);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingOrg, setDeletingOrg] = useState(false);
  const [dangerFeedback, setDangerFeedback] = useState(null);

  useEffect(() => {
    setUsername(user?.user_metadata?.username || user?.email?.split('@')[0] || '');
  }, [user]);

  useEffect(() => {
    setOrgName(currentOrg?.name || '');
    setOrgIndustry(currentOrg?.industry || '');
    setConfirmDeleteOpen(false);
    setDeleteConfirmText('');
    setDangerFeedback(null);
  }, [currentOrg]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const triggerAutoSave = async (overrides) => {
    setSaveState('saving');
    const ok = await saveRemotePreferences(overrides);
    setSaveState(ok === false ? 'failed' : 'saved');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => setSaveState('idle'), 1800);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!username.trim() || !isSupabaseConfigured || !supabase || !user?.id) return;
    setProfileSaving(true);
    setProfileFeedback(null);
    try {
      const cleanName = username.trim();
      const [profileRes, authRes] = await Promise.all([
        supabase.from('profiles').update({ username: cleanName }).eq('id', user.id).select('id').single(),
        supabase.auth.updateUser({ data: { username: cleanName } }),
      ]);
      if (profileRes.error) throw profileRes.error;
      if (authRes.error) throw authRes.error;
      setProfileFeedback({ type: 'success', text: 'Display name updated.' });
    } catch (err) {
      setProfileFeedback({ type: 'error', text: err.message || 'Could not update profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveWorkspace = async (e) => {
    e.preventDefault();
    if (!orgName.trim() || !currentOrg?.id || !isSupabaseConfigured || !supabase) return;
    setOrgSaving(true);
    setOrgFeedback(null);
    try {
      const { error } = await supabase
        .from('organizations')
        .update({ name: orgName.trim(), industry: orgIndustry.trim() || null, currency, stage_labels:labels })
        .eq('id', currentOrg.id).select('id').single();
      if (error) throw error;
      await refreshOrg();
      setOrgFeedback({ type: 'success', text: 'Workspace details saved.' });
    } catch (err) {
      setOrgFeedback({ type: 'error', text: err.message || 'Could not update workspace.' });
    } finally {
      setOrgSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordFeedback(null);
    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setPasswordSaving(true);
    const { error } = await updatePassword(newPassword);
    setPasswordSaving(false);
    if (error) {
      setPasswordFeedback({ type: 'error', text: error.message || 'Failed to update password.' });
    } else {
      setNewPassword('');
      setConfirmPassword('');
      setPasswordFeedback({ type: 'success', text: 'Password updated successfully.' });
    }
  };

  const handleDeleteWorkspace = async (e) => {
    e.preventDefault();
    if (!currentOrg?.id || orgRole !== 'owner') return;
    if (deleteConfirmText.trim() !== currentOrg.name) {
      setDangerFeedback({ type: 'error', text: `Type "${currentOrg.name}" exactly to confirm deletion.` });
      return;
    }
    setDeletingOrg(true);
    setDangerFeedback(null);
    try {
      const { error } = await deleteOrganization(currentOrg.id);
      if (error) throw error;
    } catch (err) {
      setDangerFeedback({
        type: 'error',
        text: err.message || 'Could not delete workspace. Make sure the latest database schema is applied.',
      });
    } finally {
      setDeletingOrg(false);
    }
  };

  const handleLeaveWorkspace = async () => {
    if (!currentOrg?.id || orgRole === 'owner') return;
    if (!window.confirm(`Leave "${currentOrg.name}"? You will need a new invite to rejoin.`)) return;
    setDeletingOrg(true);
    setDangerFeedback(null);
    try {
      const { error } = await leaveOrganization(currentOrg.id);
      if (error) throw error;
    } catch (err) {
      setDangerFeedback({ type: 'error', text: err.message || 'Failed to leave workspace.' });
    } finally {
      setDeletingOrg(false);
    }
  };

  const tabs = [
    { id: 'display', label: 'Appearance', icon: Palette },
    { id: 'team', label: 'Team & Members', icon: Users },
    { id: 'account', label: 'Account & Security', icon: ShieldCheck },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'leads', label: 'Lead Automation', icon: Database },
  ];

  const canManageWorkspace = ['owner', 'admin'].includes(orgRole);

  return (
    <div className="settings-page space-y-5">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-[-0.02em]">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Preferences save automatically as you adjust them.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#080808] text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {saveState === 'failed' ? <span role="alert">Saved locally only</span> : saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? (
            <>
              <Check size={12} className="text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400">Changes saved</span>
            </>
          ) : (
            <>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Auto-save on</span>
            </>
          )}
        </div>
      </div>

      {/* Unified Settings Shell */}
      <div className="tether-panel overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Navigation Rail */}
        <aside className="md:col-span-3 border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-white/[0.015] p-2.5 flex md:flex-col gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors text-left ${
                  active
                    ? 'bg-white dark:bg-white/[0.09] text-slate-900 dark:text-white shadow-xs border border-slate-200/80 dark:border-white/[0.08]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon size={14} className={active ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400'} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Right Content Area */}
        <div className="md:col-span-9 p-6 sm:p-7 min-h-[480px]">
          {activeTab === 'display' && (
            <div className="space-y-7">
              <SectionHeader
                title="Appearance"
                description="Customize your theme, accent color, font family, and table density."
              />

              {/* Theme Mode with visual mini previews */}
              <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Theme Mode</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: 'light', label: 'Light', icon: Sun, previewBg: 'bg-[#f6f8fb]', previewCard: 'bg-white border-slate-200' },
                    { id: 'dark', label: 'Dark', icon: Moon, previewBg: 'bg-[#101a18]', previewCard: 'bg-[#182522] border-white/15' },
                    { id: 'system', label: 'System', icon: Monitor, previewBg: 'bg-gradient-to-r from-[#f6f8fb] via-[#f6f8fb] to-black', previewCard: 'bg-slate-500/30 border-slate-400/30' },
                  ].map((mode) => {
                    const Icon = mode.icon;
                    const active = themeMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => {
                          setThemeMode(mode.id);
                          triggerAutoSave({ themeMode: mode.id });
                        }}
                        className={`p-3 rounded-xl border text-left transition-all ${
                          active
                            ? 'border-primary-500 bg-primary-50/40 dark:bg-primary-500/10'
                            : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className={`h-14 rounded-lg ${mode.previewBg} p-2 mb-2.5 border border-slate-200/60 dark:border-white/10 flex flex-col justify-between`}>
                          <div className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-primary-500" />
                            <span className="w-6 h-1 rounded-full bg-slate-400/40" />
                          </div>
                          <div className={`h-5 rounded border ${mode.previewCard}`} />
                        </div>
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                          <span className="flex items-center gap-1.5">
                            <Icon size={13} className={active ? 'text-primary-500' : 'text-slate-400'} />
                            {mode.label}
                          </span>
                          {active && <Check size={13} className="text-primary-500" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Accent Color */}
              <div className="pt-6 border-t border-slate-100 dark:border-white/[0.06] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Accent Color</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {ACCENTS.map((c) => {
                    const active = color === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setColor(c.id);
                          triggerAutoSave({ color: c.id });
                        }}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-xs font-semibold transition-all ${
                          active
                            ? 'border-primary-500 bg-primary-50/50 dark:bg-primary-500/10 text-slate-900 dark:text-white'
                            : 'border-slate-200/80 dark:border-white/[0.08] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <span className="w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: c.hex }}>
                          {active && <Check size={10} className="text-white" strokeWidth={3} />}
                        </span>
                        <span>{c.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Typography */}
              <div className="pt-6 border-t border-slate-100 dark:border-white/[0.06] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Typography</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FONT_PREVIEWS.map((item) => {
                    const active = font === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setFont(item.id);
                          triggerAutoSave({ font: item.id });
                        }}
                        style={{ fontFamily: item.sampleStyle }}
                        className={`flex items-center justify-between p-3.5 rounded-lg border text-left transition-all ${
                          active
                            ? 'border-primary-500 bg-primary-50/40 dark:bg-primary-500/10'
                            : 'border-slate-200/80 dark:border-white/[0.08] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">{item.label}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
                        </div>
                        <span
                          className={`text-sm font-semibold tabular-nums whitespace-nowrap ${active ? 'text-primary-600 dark:text-primary-400' : 'text-slate-400'}`}
                        >
                          {item.specimen}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Table & Layout Density */}
              <div className="pt-6 border-t border-slate-100 dark:border-white/[0.06] space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Layout &amp; Tables</p>
                <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                  <SettingToggleRow
                    label="Compact table density"
                    desc="Reduce vertical cell padding in the Leads directory"
                    checked={Boolean(compactMode)}
                    onChange={(v) => {
                      setCompactMode(v);
                      triggerAutoSave({ compactMode: v });
                    }}
                  />
                  <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">Leads per page</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Number of rows rendered per page in Leads directory
                      </p>
                    </div>
                    <select
                      value={String(rowsPerPage || '10')}
                      onChange={(e) => {
                        setRowsPerPage(e.target.value);
                        triggerAutoSave({ rowsPerPage: e.target.value });
                      }}
                      className="h-8 px-2.5 text-xs tether-input cursor-pointer"
                    >
                      <option value="10">10 rows</option>
                      <option value="25">25 rows</option>
                      <option value="50">50 rows</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'team' && <TeamSettings />}

          {activeTab === 'account' && (
            <div className="space-y-7">
              <SectionHeader
                title="Account & Security"
                description="Manage your personal profile, workspace identity, and password."
              />

              {/* Profile Form */}
              <form onSubmit={handleSaveProfile} className="space-y-3 pb-6 border-b border-slate-100 dark:border-white/[0.06]">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Your Profile</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Display Name</label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full h-9 px-3 text-xs tether-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Email</label>
                    <input
                      type="email"
                      disabled
                      value={user?.email || ''}
                      className="w-full h-9 px-3 text-xs tether-input opacity-60 cursor-not-allowed"
                    />
                  </div>
                </div>
                {profileFeedback && <InlineFeedback feedback={profileFeedback} />}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={profileSaving || !username.trim()}
                    className="px-3.5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {profileSaving && <Loader2 size={13} className="animate-spin" />}
                    Update Profile
                  </button>
                </div>
              </form>

              {/* Workspace Form */}
              <form onSubmit={handleSaveWorkspace} className="space-y-3 pb-6 border-b border-slate-100 dark:border-white/[0.06]">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Building2 size={13} />
                    Workspace Identity
                  </h3>
                  {!canManageWorkspace && (
                    <span className="text-[11px] text-slate-400">Owner / Admin only</span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Organization Name</label>
                    <input
                      type="text"
                      disabled={!canManageWorkspace}
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      className="w-full h-9 px-3 text-xs tether-input disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Industry</label>
                    <input
                      type="text"
                      disabled={!canManageWorkspace}
                      value={orgIndustry}
                      onChange={(e) => setOrgIndustry(e.target.value)}
                      placeholder="e.g. B2B SaaS"
                      className="w-full h-9 px-3 text-xs tether-input disabled:opacity-60"
                    />
                  </div>
                </div>
                <label className="block text-xs">Reporting currency
                  <select value={currency} disabled={!canManageWorkspace} onChange={e=>setCurrency(e.target.value)} className="tether-input p-2 mx-3">
                    {currencies.map(code=><option key={code}>{code}</option>)}
                  </select>
                  <span className="text-slate-500">Choose before adding leads. Amounts are never converted.</span>
                </label>
                <details className="text-xs">
                  <summary className="cursor-pointer font-semibold">Customize pipeline labels</summary>
                  <div className="grid sm:grid-cols-2 gap-3 mt-3">
                    {['New','Contacted','Demo/Help Scheduled','Negotiating','Bought','Lost'].map(stage=>
                      <label key={stage}>{stage}<input placeholder={stage} value={labels[stage]||''} maxLength={22} disabled={!canManageWorkspace}
                        onChange={e=>setLabels({...labels,[stage]:e.target.value})} className="tether-input block w-full p-2 mt-1"/></label>)}
                  </div>
                </details>
                {orgFeedback && <InlineFeedback feedback={orgFeedback} />}
                {canManageWorkspace && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={orgSaving || !orgName.trim()}
                      className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-white/[0.12] hover:bg-black dark:hover:bg-white/20 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      {orgSaving && <Loader2 size={13} className="animate-spin" />}
                      Save Workspace
                    </button>
                  </div>
                )}
              </form>

              {/* Password Form */}
              <form onSubmit={handleChangePassword} className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <KeyRound size={13} />
                  Change Password
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">New Password</label>
                    <input
                      type="password"
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full h-9 px-3 text-xs tether-input"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Confirm Password</label>
                    <input
                      type="password"
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="w-full h-9 px-3 text-xs tether-input"
                    />
                  </div>
                </div>
                {passwordFeedback && <InlineFeedback feedback={passwordFeedback} />}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={passwordSaving || !newPassword || !confirmPassword}
                    className="px-3.5 py-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    {passwordSaving && <Loader2 size={13} className="animate-spin" />}
                    Update Password
                  </button>
                </div>
              </form>

              {/* Workspace Danger Zone */}
              {currentOrg && (
                <div className="pt-6 border-t border-slate-100 dark:border-white/[0.06] space-y-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                    {orgRole === 'owner' ? <Trash2 size={13} /> : <LogOut size={13} />}
                    {orgRole === 'owner' ? 'Delete Organization' : 'Leave Organization'}
                  </h3>
                  <div className="rounded-xl border border-rose-200/80 dark:border-rose-500/25 bg-rose-50/40 dark:bg-rose-500/[0.06] p-4 space-y-3">
                    {orgRole === 'owner' ? (
                      <>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              Permanently delete &ldquo;{currentOrg.name}&rdquo;
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Removes this organization along with all leads, tasks, templates, invites, and memberships.
                            </p>
                          </div>
                          {!confirmDeleteOpen && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteOpen(true);
                                setDangerFeedback(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-500/15 text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
                            >
                              Delete Organization
                            </button>
                          )}
                        </div>

                        {confirmDeleteOpen && (
                          <form onSubmit={handleDeleteWorkspace} className="pt-3 border-t border-rose-200/60 dark:border-rose-500/20 space-y-2.5">
                            <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300">
                              Type <span className="font-semibold text-slate-900 dark:text-white">{currentOrg.name}</span> to confirm:
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="text"
                                value={deleteConfirmText}
                                onChange={(e) => setDeleteConfirmText(e.target.value)}
                                placeholder={currentOrg.name}
                                className="flex-1 h-9 px-3 text-xs tether-input"
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteOpen(false);
                                    setDeleteConfirmText('');
                                    setDangerFeedback(null);
                                  }}
                                  className="px-3 h-9 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="submit"
                                  disabled={deletingOrg || deleteConfirmText.trim() !== currentOrg.name}
                                  className="px-3.5 h-9 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
                                >
                                  {deletingOrg && <Loader2 size={13} className="animate-spin" />}
                                  Confirm Delete
                                </button>
                              </div>
                            </div>
                          </form>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            Leave &ldquo;{currentOrg.name}&rdquo;
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            You will lose access to this workspace&apos;s leads and tasks until invited again.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleLeaveWorkspace}
                          disabled={deletingOrg}
                          className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100/70 dark:hover:bg-rose-500/15 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
                        >
                          {deletingOrg && <Loader2 size={13} className="animate-spin" />}
                          Leave Workspace
                        </button>
                      </div>
                    )}
                    {dangerFeedback && <InlineFeedback feedback={dangerFeedback} />}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-6">
              <SectionHeader
                title="Notifications"
                description="Choose which lead and pipeline events trigger alerts."
              />

              <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                <SettingToggleRow
                  label="New lead received"
                  desc="Alert when a new prospect enters the workspace"
                  checked={Boolean(notificationPrefs.newLead)}
                  onChange={(v) => {
                    const next = { ...notificationPrefs, newLead: v };
                    setNotificationPrefs(next);
                    triggerAutoSave({ notificationPrefs: next });
                  }}
                />
                <SettingToggleRow
                  label="Lead or task assigned to you"
                  desc="Show assignments in your notification bell"
                  checked={Boolean(notificationPrefs.leadAssigned)}
                  onChange={(v) => {
                    const next = { ...notificationPrefs, leadAssigned: v };
                    setNotificationPrefs(next);
                    triggerAutoSave({ notificationPrefs: next });
                  }}
                />
                <SettingToggleRow
                  label="Deal closed"
                  desc="Celebrate and log notifications when deals move to Bought"
                  checked={Boolean(notificationPrefs.dealClosed)}
                  onChange={(v) => {
                    const next = { ...notificationPrefs, dealClosed: v };
                    setNotificationPrefs(next);
                    triggerAutoSave({ notificationPrefs: next });
                  }}
                />

              </div>
            </div>
          )}

          {activeTab === 'leads' && (
            <div className="space-y-6">
              <SectionHeader
                title="Lead Automation"
                description="Control default ownership assignment and automated lead scoring."
              />

              <div className="divide-y divide-slate-100 dark:divide-white/[0.06] rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
                <SettingToggleRow
                  label="Auto-assign creator as owner"
                  desc="Automatically assign newly created or imported leads to you instead of leaving them Unassigned"
                  checked={Boolean(leadPrefs.autoAssign)}
                  onChange={(v) => {
                    const next = { ...leadPrefs, autoAssign: v };
                    setLeadPrefs(next);
                    triggerAutoSave({ leadPrefs: next });
                  }}
                />
                <SettingToggleRow
                  label="Automatic lead scoring"
                  desc="Score new leads 1–10 based on contact completeness, deal value, and channel intent"
                  checked={Boolean(leadPrefs.leadScoring)}
                  onChange={(v) => {
                    const next = { ...leadPrefs, leadScoring: v };
                    setLeadPrefs(next);
                    triggerAutoSave({ leadPrefs: next });
                  }}
                />
                <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">Monthly revenue target ({workspaceDisplay(currentOrg).currency})</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Used on Overview to measure won revenue + weighted pipeline forecast
                    </p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="5000"
                    value={leadPrefs.monthlyTarget ?? 100000}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value) || 0);
                      const next = { ...leadPrefs, monthlyTarget: val };
                      setLeadPrefs(next);
                      triggerAutoSave({ leadPrefs: next });
                    }}
                    className="h-8 w-32 px-2.5 text-xs font-mono tether-input text-right"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SectionHeader({ title, description }) {
  return (
    <div className="pb-4 border-b border-slate-100 dark:border-white/[0.06]">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">{title}</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{description}</p>
    </div>
  );
}

function SettingToggleRow({ label, desc, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-900 dark:text-white">{label}</p>
        {desc && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{desc}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 focus:outline-none ${
          checked ? 'bg-primary-600' : 'bg-slate-300 dark:bg-white/15'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

function InlineFeedback({ feedback }) {
  const ok = feedback.type === 'success';
  return (
    <p
      className={`text-xs px-3 py-2 rounded-lg border ${
        ok
          ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
          : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
      }`}
    >
      {feedback.text}
    </p>
  );
}

export default SettingsPage;
