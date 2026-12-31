import { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isMfaChallengeRequired, clearMfaPassed } from "@/hooks/useMfa";
import { withClockSkewRetry, isClockSkewError } from "@/lib/supabase-retry";
import { getActiveTenantId, subscribeActiveTenantId } from "@/lib/active-tenant";
import { claimDevice, clearDeviceStore, deviceOwner } from "@/lib/offline-store";
import { offlineUserFrom } from "@/lib/offline-signin";

const SESSION_KEY = /^sb-.+-auth-token$/;

// Without internet an expired sign-in can't be renewed, so it reads as "signed
// out". Keep the person signed in on their own device until they are back
// online; every saved change is still checked by the server.
// A sign-in saved on the device can't be checked without internet, so it is
// only honoured for the account the server last accepted here - the one whose
// offline notes this device holds. Anything else reads as signed out.
const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

async function storedOfflineUser() {
  try {
    if (!isOffline()) return null;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && SESSION_KEY.test(key)) {
        return offlineUserFrom(JSON.parse(localStorage.getItem(key)), await deviceOwner());
      }
    }
  } catch { /* ignore */ }
  return null;
}

// Online, the server checks every request. Offline, nothing does, so the
// restored sign-in gets the same check as a saved one.
async function restoredUser(session) {
  if (!session?.user) return storedOfflineUser();
  if (!isOffline()) return session.user;
  try { return offlineUserFrom(session, await deviceOwner()); } catch { return null; }
}

function forgetStoredSession() {
  try {
    Object.keys(localStorage).filter((k) => SESSION_KEY.test(k)).forEach((k) => localStorage.removeItem(k));
  } catch { /* ignore */ }
}




const noop = async () => ({ data: null, error: new Error("Auth not initialized") });
const SESSION_RESTORE_TIMEOUT_MS = 6000;

const withTimeout = (promise, timeoutMs, message) => {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
};

const AuthContext = createContext({
  user: null, profile: null, roles: [], loading: true, leaderUnits: [], leaderCentres: [], myUnits: [], myMember: null,
  dataError: null,
  tenantMemberships: [],

  signUp: noop, signIn: noop, signOut: noop, resetPassword: noop, updatePassword: noop,
  isAdmin: false, isUnitLeader: false, isWSFLeader: false, isMember: false, isReportsOfficer: false, isReadOnly: false,
  isTenantOwner: false, isTenantAdmin: false,
  refreshUser: () => {},
  refetchMemberForTenant: async () => {},
  mfaRequired: false,
  refreshMfaStatus: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [roles, setRoles] = useState([]);
   const [leaderUnits, setLeaderUnits] = useState([]);
   const [leaderCentres, setLeaderCentres] = useState([]);
  const [myMember, setMyMember] = useState(null);
  const [tenantMemberships, setTenantMemberships] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [dataError, setDataError] = useState(null);
  const [mfaRequired, setMfaRequired] = useState(false);


  const refreshMfaStatus = useCallback(async () => {
    const required = await isMfaChallengeRequired();
    setMfaRequired(required);
    return required;
  }, []);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        // However the sign-in ended (here, elsewhere or by the server), notes
        // kept on this device must not outlive it.
        if (event === "SIGNED_OUT") clearDeviceStore();
        const sessionUser = event === "SIGNED_OUT" ? null : await restoredUser(session);
        setUser(sessionUser);
        if (sessionUser) {
          setLoading(false);
          setDataLoaded(false);
          setDataError(null);
          // Small delay: a freshly minted token can be a second ahead of the
          // API clock, which PostgREST rejects as "JWT issued at future".
          setTimeout(() => fetchUserData(sessionUser.id, sessionUser.email), 300);
          setTimeout(() => { refreshMfaStatus(); }, 300);
        } else {
          setProfile(null);
          setRoles([]);
          setLeaderUnits([]);
          setMyMember(null);
          setLeaderCentres([]);
          setTenantMemberships([]);
          setLoading(false);
          setDataLoaded(true);
          setDataError(null);
          setMfaRequired(false);
        }

      }
    );


    withTimeout(
      supabase.auth.getSession(),
      SESSION_RESTORE_TIMEOUT_MS,
      "Session restore timed out"
    )
      .then(async ({ data: { session } }) => {
        const sessionUser = await restoredUser(session);
        setUser(sessionUser);
        setLoading(false);
        if (sessionUser) {
          setDataLoaded(false);
          setDataError(null);
          fetchUserData(sessionUser.id, sessionUser.email);
          refreshMfaStatus();
        } else {
          setDataLoaded(true);
        }


      })
      .catch(async (err) => {
        console.warn("Unable to restore auth session:", err?.message || err);
        const offlineUser = await storedOfflineUser();
        if (offlineUser) {
          setUser(offlineUser);
          setLoading(false);
          fetchUserData(offlineUser.id, offlineUser.email);
          return;
        }
        setUser(null);
        setProfile(null);
        setRoles([]);
        setLeaderUnits([]);
        setMyMember(null);
        setLeaderCentres([]);
        setTenantMemberships([]);
        setLoading(false);
        setDataLoaded(true);
      });

    return () => subscription.unsubscribe();
  }, []);

  async function fetchUserData(userId, userEmail) {
    // Hard safety net: if Supabase calls hang (e.g., preview proxy issues),
    // unblock the UI after 12s. Treat it as an error, never as "no access".
    const safetyTimer = setTimeout(() => {
      setLoading(false);
      setDataError(new Error("Timed out loading your account."));
      setDataLoaded(true);
    }, 12000);

    try {
      const q = (fn) => withClockSkewRetry(fn);
      const [profileRes, rolesRes, unitsRes, memberRes, tmRes] = await Promise.allSettled([
        q(() => supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle()),
        q(() => supabase.from("user_roles").select("role").eq("user_id", userId)),
        q(() => supabase.from("unit_leader_assignments").select("unit_name").eq("user_id", userId)),
        q(() => supabase.from("members").select("*, wsf_centres!fk_members_wsf_centre(name)").eq("user_id", userId).order("created_at", { ascending: false }).limit(1).maybeSingle()),
        q(() => supabase.from("tenant_memberships").select("tenant_id, role, tenants(slug, name)").eq("user_id", userId)),
      ]);

      const profileData = profileRes.status === "fulfilled" ? profileRes.value?.data : null;
      const rolesData = rolesRes.status === "fulfilled" ? rolesRes.value?.data : null;
      const unitsData = unitsRes.status === "fulfilled" ? unitsRes.value?.data : null;
      const memberData = memberRes.status === "fulfilled" ? memberRes.value?.data : null;
      const tmData = tmRes.status === "fulfilled" ? tmRes.value?.data : null;

      // The membership lookup decides whether the account has church access,
      // so a failure there must never be read as "no membership".
      const tmError = tmRes.status === "rejected"
        ? (tmRes.reason || new Error("Could not load your church access."))
        : tmRes.value?.error || null;
      if (tmError) {
        console.warn("tenant_memberships lookup failed:", tmError.message || tmError);
        setDataError(tmError);
      } else {
        setDataError(null);
        // The server accepted this sign-in: this device may now keep this
        // person's notes for offline use (and drops anyone else's).
        if (!isOffline()) claimDevice(userId);
      }

      setProfile(profileData);
      setRoles(rolesData?.map((r) => r.role) || []);
      setLeaderUnits(unitsData?.map((u) => u.unit_name) || []);
      setTenantMemberships(tmData || []);
      setMyMember(memberData);

      // Fetch WSF centres led by this user (via their member record)
      if (memberData?.id) {
        try {
          const { data: centres } = await supabase
            .from("wsf_centres")
            .select("name")
            .eq("leader_id", memberData.id);
          setLeaderCentres(centres?.map((c) => c.name) || []);
        } catch {
          setLeaderCentres([]);
        }
      } else {
        setLeaderCentres([]);
      }
    } catch (err) {
      console.error("Error fetching user data:", err);
      setDataError(err);
    } finally {
      clearTimeout(safetyTimer);
      setLoading(false);
      setDataLoaded(true);
    }
  }


  // Refetch the member record scoped to a specific tenant. Called by TenantContext
  // once the active tenant is known, so `myMember` reflects the current tenant even
  // when the user has member rows in multiple tenants.
  const refetchMemberForTenant = useCallback(async (tenantId) => {
    if (!user?.id || !tenantId) return;
    try {
      const { data, error } = await withClockSkewRetry(() => supabase
        .from("members")
        .select("*, wsf_centres!fk_members_wsf_centre(name)")
        .eq("user_id", user.id)
        .eq("tenant_id", tenantId)
        .maybeSingle());
      // A transient failure must not wipe the member record we already have.
      if (error) {
        console.warn("refetchMemberForTenant error:", error.message || error);
        return;
      }
      setMyMember(data);
      if (data?.id) {
        const { data: centres } = await supabase
          .from("wsf_centres")
          .select("name")
          .eq("tenant_id", tenantId)
          .eq("leader_id", data.id);
        setLeaderCentres(centres?.map((c) => c.name) || []);
      } else {
        setLeaderCentres([]);
      }
    } catch (err) {
      console.warn("refetchMemberForTenant failed:", err?.message || err);
    }
  }, [user?.id]);

  const refreshUser = useCallback(() => {
    if (user) fetchUserData(user.id, user.email);
  }, [user]);


  const signUp = async (email, password, fullName, tenantSlug) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName, ...(tenantSlug ? { tenant_slug: tenantSlug } : {}) },
        emailRedirectTo: tenantSlug
          ? `${window.location.origin}/t/${tenantSlug}`
          : window.location.origin,
      },
    });
    return { data, error };
  };

  const signIn = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    return { data, error };
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    // Without internet the sign-out can't reach the server: still forget the
    // sign-in on this device so the next person can't open the account.
    if (error) forgetStoredSession();
    // Notes kept on this device for offline use must not outlive the sign-in.
    await clearDeviceStore();
    try {
      if (user?.id) Object.keys(localStorage).filter((k) => k.startsWith(`sermon-draft:${user.id}:`)).forEach((k) => localStorage.removeItem(k));
    } catch { /* ignore */ }
    clearMfaPassed();
    setUser(null);
    setProfile(null);
    setRoles([]);
    setLeaderUnits([]);
     setMyMember(null);
     setLeaderCentres([]);
     setTenantMemberships([]);
     setMfaRequired(false);
  };


  const resetPassword = async (email, tenantSlug) => {
    const redirectTo = tenantSlug
      ? `${window.location.origin}/t/${tenantSlug}/reset-password`
      : `${window.location.origin}/reset-password`;
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    return { data, error };
  };

  const updatePassword = async (password) => {
    const { data, error } = await supabase.auth.updateUser({ password });
    return { data, error };
  };

  // Derive tenant-level admin status for the church the user is CURRENTLY in.
  // Owning one church must not grant owner-level UI inside another church.
  const [activeTenantId, setActiveTenantIdState] = useState(getActiveTenantId());
  useEffect(() => subscribeActiveTenantId(setActiveTenantIdState), []);

  const activeMembership = activeTenantId
    ? tenantMemberships.find((m) => m.tenant_id === activeTenantId)
    : null;
  // Before the tenant context resolves, fall back to the broadest membership so
  // admin-only routes don't flash a redirect during the initial load.
  const effectiveRole = activeTenantId
    ? activeMembership?.role || null
    : tenantMemberships.some((m) => m.role === "owner")
      ? "owner"
      : tenantMemberships.some((m) => m.role === "admin")
        ? "admin"
        : null;
  const isTenantOwner = effectiveRole === "owner";
  const isTenantAdmin = effectiveRole === "owner" || effectiveRole === "admin";


  const isReportsOfficer = roles.includes("reports_officer");
  // Bridge: treat tenant owners/admins as app-level admins
  const isAdmin = roles.includes("admin") || roles.includes("super_admin") || isTenantAdmin;
  const isUnitLeader = roles.includes("unit_leader");
  const isWSFLeader = roles.includes("wsf_leader");
  const isMember = roles.includes("member");
  // Reports Officer is read-only unless they ALSO hold a write-capable role
  const isReadOnly = isReportsOfficer && !isAdmin && !isUnitLeader && !isWSFLeader;

  // Units the current user belongs to (from their member row), parsed from comma-separated church_unit
  const myUnits = useMemo(() => {
    const raw = myMember?.church_unit;
    if (!raw || typeof raw !== "string") return [];
    return raw.split(",").map((u) => u.trim()).filter((u) => u && u !== "None");
  }, [myMember?.church_unit]);

  const value = useMemo(() => ({
    user, profile, roles, loading, dataLoaded, dataError, leaderUnits, leaderCentres, myUnits, myMember, tenantMemberships,
    signUp, signIn, signOut, resetPassword, updatePassword,
    isAdmin, isUnitLeader, isWSFLeader, isMember, isReportsOfficer, isReadOnly,
    isTenantOwner, isTenantAdmin,
    refreshUser,
    refetchMemberForTenant,
    mfaRequired, refreshMfaStatus,
  }), [user, profile, roles, loading, dataLoaded, dataError, leaderUnits, leaderCentres, myUnits, myMember, tenantMemberships,
       isAdmin, isUnitLeader, isWSFLeader, isMember, isReportsOfficer, isReadOnly, isTenantOwner, isTenantAdmin,
       refreshUser, refetchMemberForTenant, mfaRequired, refreshMfaStatus]);




  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
