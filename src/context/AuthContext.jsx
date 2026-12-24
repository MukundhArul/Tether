import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

const AuthContext = createContext();

function getOrgStorageKey(userId) {
  return `tether-current-org:${userId}`;
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [currentOrg, setCurrentOrg] = useState(null);
  const [orgRole, setOrgRole] = useState(null);
  const [myOrgs, setMyOrgs] = useState([]);
  const [orgMembers, setOrgMembers] = useState([]);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const activeUser = useRef(null);
  const membershipRequest = useRef(0);
  const directoryRequest = useRef(0);
  const currentOrgIdRef = useRef(null);

  const fetchOrgMembers = useCallback(async (targetOrgId) => {
    const request = ++directoryRequest.current;
    setOrgMembers([]);
    if (!isSupabaseConfigured || !supabase || !targetOrgId) {
      setOrgMembers([]);
      return [];
    }
    try {
      const { data: memberRows, error: membersErr } = await supabase
        .from('organization_members')
        .select('id, user_id, role, created_at')
        .eq('org_id', targetOrgId)
        .order('created_at', { ascending: true });

      if (membersErr || !Array.isArray(memberRows)) {
        setOrgMembers([]);
        return [];
      }

      const userIds = [...new Set(memberRows.map((m) => m.user_id).filter(Boolean))];
      const profileMap = {};
      if (userIds.length > 0) {
        const { data: profileRows } = await supabase
          .from('profiles')
          .select('id, email, username')
          .in('id', userIds);

        (profileRows || []).forEach((p) => {
          profileMap[p.id] = p;
        });
      }

      const hydrated = memberRows.map((m) => {
        const profile = profileMap[m.user_id];
        const email = profile?.email || '';
        const username = profile?.username || '';
        const displayName = username || (email ? email.split('@')[0] : '') || `Member (${String(m.user_id).slice(0, 6)})`;
        return {
          id: m.id,
          userId: m.user_id,
          role: m.role,
          email,
          username,
          displayName,
        };
      });

      for (const member of hydrated) {
        if (hydrated.some(other=>other.userId!==member.userId && other.displayName===member.displayName)) {
          member.displayName += ' · '+(member.email || member.userId.slice(0,6));
        }
      }
      if (request === directoryRequest.current) setOrgMembers(hydrated);
      return hydrated;
    } catch (err) {
      console.error('Error fetching org members:', err);
      setOrgMembers([]);
      return [];
    }
  }, []);

  useEffect(() => {
    currentOrgIdRef.current = currentOrg?.id ?? null;
  }, [currentOrg?.id]);

  const fetchOrganization = async (userId, requestedId) => {
    const request = ++membershipRequest.current;
    if (!supabase || !userId) return;
    try {
      const { data: memberData, error: memberError } = await supabase
        .from('organization_members')
        .select('org_id, role, organizations(*)')
        .eq('user_id', userId);

      if (request !== membershipRequest.current) return;
      if (memberError && memberError.code !== 'PGRST116') {
        console.error('Error fetching organization:', memberError);
      }

      const memberships = Array.isArray(memberData) ? memberData.filter((m) => m.organizations) : [];
      setMyOrgs(memberships);

      if (memberships.length > 0) {
        let savedOrgId = null;
        try {
          savedOrgId = window.localStorage.getItem(getOrgStorageKey(userId));
        } catch {
          savedOrgId = null;
        }

        const preferredId = requestedId || currentOrgIdRef.current || savedOrgId;
        const selected = memberships.find((m) => m.org_id === preferredId) || memberships[0];

        if (selected.org_id !== currentOrgIdRef.current) setOrgMembers([]);
        setCurrentOrg(selected.organizations);
        setOrgRole(selected.role);
        try {
          window.localStorage.setItem(getOrgStorageKey(userId), selected.org_id);
        } catch {
          // Ignore storage errors
        }
      } else {
        setCurrentOrg(null);
        setOrgRole(null);
      }
    } catch (err) {
      console.error('Exception fetching organization:', err);
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return undefined;
    }

    let isMounted = true;
    const invalidateRequests = () => { membershipRequest.current++; };

    // INITIAL_SESSION and subsequent sign-ins share one membership request.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      if (nextSession?.user && activeUser.current !== nextSession.user.id) {
        setAuthLoading(true);
        setCurrentOrg(null);
        currentOrgIdRef.current = null;
        setMyOrgs([]);
        setOrgMembers([]);
        setOrgRole(null);
      }
      activeUser.current = nextSession?.user?.id ?? null;
      setSession(nextSession ?? null);
      if (nextSession?.user) {
        const request = membershipRequest.current + 1;
        fetchOrganization(nextSession.user.id).finally(() => {
          if (isMounted && request === membershipRequest.current) setAuthLoading(false);
        });
      } else {
        membershipRequest.current++;
        directoryRequest.current++;
        setMyOrgs([]);
        setCurrentOrg(null);
        setOrgRole(null);
        setOrgMembers([]);
        setAuthLoading(false);
      }
    });

    return () => {
      isMounted = false;
      invalidateRequests();
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    fetchOrgMembers(currentOrg?.id);
  }, [currentOrg?.id, fetchOrgMembers]);

  const value = useMemo(() => {
    const signIn = async ({ email, password }) => {
      if (!supabase) return { error: new Error('Supabase is not configured.') };
      return supabase.auth.signInWithPassword({ email, password });
    };

    const signUp = async ({ email, password, options }) => {
      if (!supabase) return { error: new Error('Supabase is not configured.') };
      return supabase.auth.signUp({ email, password, options });
    };

    const signOut = async () => {
      if (!supabase) return { error: null };
      const res = await supabase.auth.signOut();
      setMyOrgs([]);
      setCurrentOrg(null);
      setOrgRole(null);
      setOrgMembers([]);
      return res;
    };

    const resetPasswordForEmail = async (email) => {
      if (!supabase) return { error: new Error('Supabase is not configured.') };
      return supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
    };

    const updatePassword = async (password) => {
      if (!supabase) return { error: new Error('Supabase is not configured.') };
      return supabase.auth.updateUser({ password });
    };

    const switchOrg = (orgId) => {
      const org = myOrgs.find((m) => m.org_id === orgId);
      if (org && orgId !== currentOrgIdRef.current) {
        setOrgMembers([]);
        setCurrentOrg(org.organizations);
        setOrgRole(org.role);
        if (session?.user?.id) {
          try {
            window.localStorage.setItem(getOrgStorageKey(session.user.id), org.org_id);
          } catch {
            // Ignore storage errors
          }
        }
      }
    };

    const refreshOrg = async (requestedId) => {
      if (session?.user?.id) {
        await fetchOrganization(session.user.id,requestedId);
      }
    };

    const deleteOrganization = async (orgId) => {
      if (!supabase || !session?.user?.id || !orgId) {
        return { error: new Error('Unable to delete workspace right now.') };
      }
      const { error } = await supabase
        .from('organizations')
        .delete()
        .eq('id', orgId).select('id').single();

      if (error) return { error };

      if (currentOrgIdRef.current === orgId) {
        currentOrgIdRef.current = null;
      }
      try {
        const key = getOrgStorageKey(session.user.id);
        if (window.localStorage.getItem(key) === orgId) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors
      }
      await fetchOrganization(session.user.id);
      return { error: null };
    };

    const leaveOrganization = async (orgId) => {
      if (!supabase || !session?.user?.id || !orgId) {
        return { error: new Error('Unable to leave workspace right now.') };
      }
      const { error } = await supabase
        .from('organization_members')
        .delete()
        .eq('org_id', orgId)
        .eq('user_id', session.user.id).select('id').single();

      if (error) return { error };

      if (currentOrgIdRef.current === orgId) {
        currentOrgIdRef.current = null;
      }
      try {
        const key = getOrgStorageKey(session.user.id);
        if (window.localStorage.getItem(key) === orgId) {
          window.localStorage.removeItem(key);
        }
      } catch {
        // Ignore storage errors
      }
      await fetchOrganization(session.user.id);
      return { error: null };
    };

    const refreshOrgMembers = () => fetchOrgMembers(currentOrg?.id);

    return {
      user: session?.user ?? null,
      session,
      currentOrg,
      orgRole,
      myOrgs,
      orgMembers,
      switchOrg,
      authLoading,
      refreshOrg,
      refreshOrgMembers,
      deleteOrganization,
      leaveOrganization,
      signIn,
      signUp,
      signOut,
      resetPasswordForEmail,
      updatePassword,
    };
  }, [session, currentOrg, orgRole, authLoading, myOrgs, orgMembers, fetchOrgMembers]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
