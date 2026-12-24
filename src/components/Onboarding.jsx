import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building, ArrowRight, Loader2, LogOut, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';
import AuthShell from './AuthShell';

export default function Onboarding() {
  const { refreshOrg, signOut, myOrgs, switchOrg } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(myOrgs?.length > 0 ? 'select' : 'create');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [orgName, setOrgName] = useState('');
  const [industry, setIndustry] = useState('');
  const [inviteToken, setInviteToken] = useState('');

  const handleSignOut = async () => {
    await signOut();
    navigate('/sign-in');
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data: org, error: rpcError } = await supabase.rpc('create_organization', {
        org_name: orgName.trim(),
        org_industry: industry.trim(),
      });

      if (rpcError) throw rpcError;

      await refreshOrg(org?.id);
      navigate('/');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to create organization');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinOrg = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const { data: result, error: rpcError } = await supabase.rpc('accept_invitation', {
        invite_token: inviteToken.trim(),
      });

      if (rpcError) throw rpcError;

      await refreshOrg(result?.org_id);
      navigate('/');
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to join organization');
    } finally {
      setLoading(false);
    }
  };

  const topControls = (
    <>
      {myOrgs?.length > 0 && (
        <button
          onClick={() => navigate('/')}
          className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-white/5 transition-colors"
          title="Back to Dashboard"
        >
          <ArrowLeft size={17} />
        </button>
      )}
      <button
        onClick={handleSignOut}
        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
        title="Sign Out"
      >
        <LogOut size={17} />
      </button>
    </>
  );

  return (
    <AuthShell
      title="Select a workspace"
      subtitle="Switch between your teams, create a new workspace, or redeem an invite token."
      topRight={topControls}
    >
      <div className="flex border-b border-slate-100 dark:border-white/[0.06] mb-5 -mx-2">
        {myOrgs?.length > 0 && (
          <button
            onClick={() => setActiveTab('select')}
            className={`flex-1 pb-3 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'select'
              ? 'border-primary-600 text-primary-600 dark:text-primary-400'
              : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
              }`}
          >
            Your Orgs
          </button>
        )}
        <button
          onClick={() => setActiveTab('create')}
          className={`flex-1 pb-3 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'create'
            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
        >
          Create Org
        </button>
        <button
          onClick={() => setActiveTab('join')}
          className={`flex-1 pb-3 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'join'
            ? 'border-primary-600 text-primary-600 dark:text-primary-400'
            : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
            }`}
        >
          Join Org
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-lg text-xs border border-rose-200 dark:border-rose-500/30">
          {error}
        </div>
      )}

      {activeTab === 'select' && myOrgs?.length > 0 && (
        <div className="space-y-2.5">
          {myOrgs.map((m) => (
            <button
              key={m.org_id}
              onClick={() => {
                switchOrg(m.org_id);
                navigate('/');
              }}
              className="w-full flex items-center justify-between p-3.5 bg-slate-50/80 dark:bg-white/[0.03] hover:bg-slate-100 dark:hover:bg-white/[0.07] border border-slate-200/80 dark:border-white/10 rounded-lg transition-all text-left"
            >
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.organizations?.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 capitalize mt-0.5">Role: {m.role}</p>
              </div>
              <ArrowRight size={15} className="text-slate-400" />
            </button>
          ))}
        </div>
      )}

      {activeTab === 'create' && (
        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Organization Name</label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="e.g. Acme Corp"
              className="w-full h-10 px-3.5 text-sm tether-input"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Industry</label>
            <input
              type="text"
              required
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. B2B SaaS, Consulting"
              className="w-full h-10 px-3.5 text-sm tether-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !orgName || !industry}
            className="w-full h-10 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <><Building size={15} /> Create Workspace</>}
          </button>
        </form>
      )}

      {activeTab === 'join' && (
        <form onSubmit={handleJoinOrg} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Invite Token</label>
            <input
              type="text"
              required
              value={inviteToken}
              onChange={(e) => setInviteToken(e.target.value)}
              placeholder="Paste your invite code here"
              className="w-full h-10 px-3.5 text-sm font-mono tether-input"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !inviteToken}
            className="w-full h-10 bg-slate-900 dark:bg-primary-600 hover:bg-black dark:hover:bg-primary-700 text-white rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <>Join Workspace <ArrowRight size={15} /></>}
          </button>
        </form>
      )}
    </AuthShell>
  );
}
