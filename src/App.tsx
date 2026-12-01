import { useCallback, useEffect, useRef, useState } from 'react';
import { TeacherLogin } from './components/TeacherLogin';
import { TeacherDashboard } from './components/TeacherDashboard';
import { StudentExamPortal } from './components/StudentExamPortal';
import { ToastProvider } from './components/ToastProvider';
import { setTeacherUnauthorizedHandler } from './api';
import type { StudentExamRouteParams, TeacherProfile } from './types';

function parseRouteFromLocation(): {
  mode: 'teacher' | 'student';
  studentParams: StudentExamRouteParams;
  standaloneMonitoring: boolean;
  standalonePackageId: number | null;
} {
  const rawHash = window.location.hash || '';
  const withoutHash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const [rawPath, rawHashQuery = ''] = withoutHash.split('?');
  const normalizedPath = rawPath.replace(/^\/+/, '').toLowerCase();

  const searchParams = new URLSearchParams(window.location.search);
  const hashParams = new URLSearchParams(rawHashQuery);

  const rawToken = hashParams.get('token') ?? searchParams.get('token') ?? '';
  const rawNis = hashParams.get('nis') ?? searchParams.get('nis') ?? '';
  const rawPin = hashParams.get('pin') ?? searchParams.get('pin') ?? '';
  const rawSim = hashParams.get('sim') ?? searchParams.get('sim') ?? '';
  const rawPackageId = hashParams.get('packageId') ?? searchParams.get('packageId') ?? '';

  const token = rawToken.trim().toUpperCase() || undefined;
  const nis = rawNis.trim() || undefined;
  const pin = rawPin.trim() || undefined;
  const isSimulator = rawSim === '1' || rawSim.toLowerCase() === 'true';
  const parsedPackageId = Number(rawPackageId);
  const standalonePackageId =
    Number.isFinite(parsedPackageId) && parsedPackageId > 0 ? parsedPackageId : null;

  const isStudentRoute =
    normalizedPath === 'exam' ||
    normalizedPath.startsWith('exam/') ||
    Boolean(token);

  const standaloneMonitoring =
    !isStudentRoute &&
    (normalizedPath === 'monitoring' || normalizedPath.startsWith('monitoring/'));

  return {
    mode: isStudentRoute ? 'student' : 'teacher',
    studentParams: {
      token,
      nis,
      pin,
      hasExplicitParams: Boolean(token || nis || pin),
      isSimulator,
    },
    standaloneMonitoring,
    standalonePackageId,
  };
}

const TEACHER_SESSION_KEY = 'examflow_teacher_session';

function parseTeacherTokenExp(token: string): number | null {
  try {
    const payloadPart = token.split('.')[0];
    if (!payloadPart) return null;
    const base64 = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = atob(padded);
    const parsed = JSON.parse(json) as { exp?: unknown };
    return typeof parsed?.exp === 'number' && Number.isFinite(parsed.exp) ? parsed.exp : null;
  } catch {
    return null;
  }
}

function parseStoredSessionPayload(raw: string | null): { token: string; profile: TeacherProfile } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { token?: unknown; profile?: TeacherProfile };
    if (
      typeof parsed?.token === 'string' &&
      parsed.token.length > 0 &&
      parsed.profile &&
      typeof parsed.profile.id === 'number' &&
      typeof parsed.profile.nip === 'string'
    ) {
      const exp = parseTeacherTokenExp(parsed.token);
      if (exp !== null && exp <= Date.now()) {
        return null;
      }
      return { token: parsed.token, profile: parsed.profile };
    }
    return null;
  } catch {
    return null;
  }
}

function readStoredTeacherSession(): { token: string; profile: TeacherProfile } | null {
  try {
    const localRaw = window.localStorage.getItem(TEACHER_SESSION_KEY);
    const fromLocal = parseStoredSessionPayload(localRaw);
    if (fromLocal) return fromLocal;
    if (localRaw) {
      window.localStorage.removeItem(TEACHER_SESSION_KEY);
    }

    // One-time migration fallback from legacy sessionStorage
    const legacyRaw = window.sessionStorage.getItem(TEACHER_SESSION_KEY);
    const fromLegacy = parseStoredSessionPayload(legacyRaw);
    if (fromLegacy) {
      window.localStorage.setItem(TEACHER_SESSION_KEY, JSON.stringify(fromLegacy));
      window.sessionStorage.removeItem(TEACHER_SESSION_KEY);
      return fromLegacy;
    }
    if (legacyRaw) {
      window.sessionStorage.removeItem(TEACHER_SESSION_KEY);
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [routeState, setRouteState] = useState(() => parseRouteFromLocation());
  const [initialSession] = useState(() => readStoredTeacherSession());
  const [teacherToken, setTeacherToken] = useState<string | null>(() => initialSession?.token ?? null);
  const [teacherProfile, setTeacherProfile] = useState<TeacherProfile | null>(() => initialSession?.profile ?? null);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);
  const activeTokenRef = useRef<string | null>(teacherToken);
  activeTokenRef.current = teacherToken;

  useEffect(() => {
    function handleHashChange() {
      setRouteState(parseRouteFromLocation());
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  function openStudentPortal(simulator = false) {
    window.location.hash = simulator ? '#/exam?sim=1' : '#/exam';
    setRouteState(parseRouteFromLocation());
  }

  function openTeacherPortal() {
    if (window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (teacherToken && teacherProfile) {
      let targetTab = 'packages';
      try {
        const raw = window.sessionStorage.getItem('examflow_dashboard_state');
        if (raw) {
          const parsed = JSON.parse(raw) as { tab?: string };
          if (typeof parsed?.tab === 'string' && parsed.tab.length > 0) {
            targetTab = parsed.tab;
          }
        }
      } catch {
        // Ignore storage errors
      }
      window.location.hash = `#/dashboard/${targetTab}`;
    } else {
      window.location.hash = '';
    }
    setRouteState(parseRouteFromLocation());
  }

  function exitStandaloneMonitoring() {
    window.location.hash = '#/dashboard/monitoring';
    setRouteState(parseRouteFromLocation());
  }

  function handleTeacherLogin(token: string, profile: TeacherProfile) {
    try {
      window.localStorage.setItem(TEACHER_SESSION_KEY, JSON.stringify({ token, profile }));
    } catch {
      // Ignore storage quota errors
    }
    setLogoutNotice(null);
    setTeacherToken(token);
    setTeacherProfile(profile);
  }

  const handleTeacherTokenRefresh = useCallback(
    (newToken: string, updatedProfile?: TeacherProfile) => {
      const nextProfile = updatedProfile ?? teacherProfile;
      if (!nextProfile) return;
      try {
        window.localStorage.setItem(
          TEACHER_SESSION_KEY,
          JSON.stringify({ token: newToken, profile: nextProfile })
        );
      } catch {
        // Ignore storage quota errors
      }
      setTeacherToken(newToken);
      if (updatedProfile) {
        setTeacherProfile(updatedProfile);
      }
    },
    [teacherProfile]
  );

  const handleTeacherLogout = useCallback((reason?: string) => {
    try {
      window.localStorage.removeItem(TEACHER_SESSION_KEY);
      window.sessionStorage.removeItem(TEACHER_SESSION_KEY);
      window.sessionStorage.removeItem('examflow_dashboard_state');
    } catch {
      // Ignore storage access errors
    }
    const lowerHash = window.location.hash.toLowerCase();
    if (lowerHash.startsWith('#/dashboard') || lowerHash.startsWith('#/monitoring')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setRouteState(parseRouteFromLocation());
    }
    setTeacherToken(null);
    setTeacherProfile(null);
    setLogoutNotice(reason || null);
  }, []);

  // Cross-tab teacher session sync (login, token refresh, logout)
  useEffect(() => {
    function handleStorageSync(e: StorageEvent) {
      if (e.key !== null && e.key !== TEACHER_SESSION_KEY) return;
      const synced = parseStoredSessionPayload(e.newValue);
      if (!synced) {
        if (activeTokenRef.current) {
          try {
            window.sessionStorage.removeItem('examflow_dashboard_state');
          } catch {
            // ignore
          }
          setTeacherToken(null);
          setTeacherProfile(null);
          setLogoutNotice('Sesi Anda telah diakhiri dari tab atau perangkat lain.');
        }
        return;
      }
      setLogoutNotice(null);
      setTeacherToken(synced.token);
      setTeacherProfile(synced.profile);
    }

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  useEffect(() => {
    setTeacherUnauthorizedHandler((message) => {
      if (!activeTokenRef.current) return;
      handleTeacherLogout(message);
    });
    return () => setTeacherUnauthorizedHandler(null);
  }, [handleTeacherLogout]);

  useEffect(() => {
    if (!teacherToken) return;
    const exp = parseTeacherTokenExp(teacherToken);
    if (exp === null) return;

    const expiredMessage = 'Sesi login 12 jam telah berakhir. Silakan masuk kembali.';
    const remainingMs = exp - Date.now();
    if (remainingMs <= 0) {
      handleTeacherLogout(expiredMessage);
      return;
    }

    const timerId = window.setTimeout(
      () => handleTeacherLogout(expiredMessage),
      Math.min(remainingMs, 2147483647)
    );

    const checkExpiryOnResume = () => {
      if (document.visibilityState === 'visible' && Date.now() >= exp) {
        handleTeacherLogout(expiredMessage);
      }
    };

    window.addEventListener('focus', checkExpiryOnResume);
    document.addEventListener('visibilitychange', checkExpiryOnResume);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener('focus', checkExpiryOnResume);
      document.removeEventListener('visibilitychange', checkExpiryOnResume);
    };
  }, [teacherToken, handleTeacherLogout]);

  return (
    <ToastProvider>
      {routeState.mode === 'student' ? (
        <StudentExamPortal
          routeParams={routeState.studentParams}
          onBackToTeacher={openTeacherPortal}
        />
      ) : !teacherToken || !teacherProfile ? (
        <TeacherLogin
          notice={logoutNotice}
          onSuccess={handleTeacherLogin}
          onOpenStudentPortal={() => openStudentPortal(false)}
        />
      ) : (
        <TeacherDashboard
          token={teacherToken}
          teacher={teacherProfile}
          standaloneMonitoring={routeState.standaloneMonitoring}
          standalonePackageId={routeState.standalonePackageId}
          onExitStandaloneMonitoring={exitStandaloneMonitoring}
          onLogout={handleTeacherLogout}
          onTokenRefresh={handleTeacherTokenRefresh}
          onOpenStudentPortal={() => openStudentPortal(true)}
        />
      )}
    </ToastProvider>
  );
}
