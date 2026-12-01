import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Layers,
  Activity,
  BookOpen,
  Users,
  FileSpreadsheet,
  Smartphone,
  LogOut,
  ExternalLink,
  KeyRound,
  X,
  UserCog,
  Eye,
  EyeOff,
  Menu,
  ShieldAlert,
} from 'lucide-react';
import { teacherApi } from '../api';
import { useToast } from './ToastProvider';
import {
  buildNonOverlayState,
  isOverlayHistoryState,
  useBackOverlay,
} from '../hooks/useBackOverlay';
import type {
  ClassItem,
  ExamPackage,
  ProctorOption,
  SubjectItem,
  TeacherAssignment,
  TeacherProfile,
} from '../types';
import { PackagesView } from './PackagesView';
import { LiveMonitoringView } from './LiveMonitoringView';
import { QuestionBankView } from './QuestionBankView';
import { StudentsView } from './StudentsView';
import { GradeRecapView } from './GradeRecapView';
import { ExambroDocsView } from './ExambroDocsView';
import { AdminManagementView } from './AdminManagementView';

type DashboardTab = 'packages' | 'monitoring' | 'questions' | 'students' | 'recap' | 'exambro' | 'admin';

interface TeacherDashboardProps {
  token: string;
  teacher: TeacherProfile;
  standaloneMonitoring?: boolean;
  standalonePackageId?: number | null;
  onExitStandaloneMonitoring?: () => void;
  onLogout: (reason?: string) => void;
  onTokenRefresh: (newToken: string, profile?: TeacherProfile) => void;
  onOpenStudentPortal: () => void;
}

const TAB_LABELS: Record<DashboardTab, string> = {
  packages: 'Paket Ujian & Token',
  monitoring: 'Live Monitoring',
  questions: 'Bank Soal',
  students: 'Siswa & PIN Semester',
  recap: 'Rekap Nilai & CSV',
  exambro: 'Penugasan & API Exambro',
  admin: 'Master Data Sekolah',
};

const DASHBOARD_STATE_KEY = 'examflow_dashboard_state';
const ALL_DASHBOARD_TABS: DashboardTab[] = [
  'packages',
  'monitoring',
  'questions',
  'students',
  'recap',
  'admin',
  'exambro',
];
const TEACHER_DASHBOARD_TABS: DashboardTab[] = [
  'packages',
  'monitoring',
  'questions',
  'students',
  'recap',
];

function getAllowedTabs(role: 'ADMIN' | 'TEACHER'): DashboardTab[] {
  return role === 'ADMIN' ? ALL_DASHBOARD_TABS : TEACHER_DASHBOARD_TABS;
}

function parseDashboardTabFromHash(role: 'ADMIN' | 'TEACHER'): DashboardTab | null {
  if (typeof window === 'undefined') return null;
  const rawHash = window.location.hash || '';
  const withoutHash = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const [rawPath] = withoutHash.split('?');
  const normalized = rawPath.replace(/^\/+/, '').toLowerCase();
  if (!normalized) return null;
  if (normalized === 'dashboard') return 'packages';
  if (normalized.startsWith('dashboard/')) {
    const candidate = normalized.slice('dashboard/'.length).split('/')[0] as DashboardTab;
    if (ALL_DASHBOARD_TABS.includes(candidate)) {
      return getAllowedTabs(role).includes(candidate) ? candidate : 'packages';
    }
  }
  return null;
}

function getDashboardHash(tab: DashboardTab): string {
  return `#/dashboard/${tab}`;
}

function readStoredDashboardState(role: 'ADMIN' | 'TEACHER'): {
  tab: DashboardTab;
  packageId: number | null;
} {
  const hashTab = parseDashboardTabFromHash(role);
  const allowedTabs = getAllowedTabs(role);
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_STATE_KEY);
    if (!raw) return { tab: hashTab ?? 'packages', packageId: null };
    const parsed = JSON.parse(raw) as { tab?: DashboardTab; packageId?: number | null };
    const storedTab = parsed?.tab && allowedTabs.includes(parsed.tab) ? parsed.tab : 'packages';
    const packageId = typeof parsed?.packageId === 'number' ? parsed.packageId : null;
    return { tab: hashTab ?? storedTab, packageId };
  } catch {
    return { tab: hashTab ?? 'packages', packageId: null };
  }
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  token,
  teacher,
  standaloneMonitoring = false,
  standalonePackageId = null,
  onExitStandaloneMonitoring,
  onLogout,
  onTokenRefresh,
  onOpenStudentPortal,
}) => {
  const toast = useToast();
  const [initialUi] = useState(() => readStoredDashboardState(teacher.role));
  const [activeTab, setActiveTab] = useState<DashboardTab>(() =>
    standaloneMonitoring ? 'monitoring' : initialUi.tab
  );
  const [packages, setPackages] = useState<ExamPackage[]>([]);
  const [assignments, setAssignments] = useState<TeacherAssignment[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [proctorTeachers, setProctorTeachers] = useState<ProctorOption[]>([]);
  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(() =>
    standaloneMonitoring && standalonePackageId ? standalonePackageId : initialUi.packageId
  );
  const [loading, setLoading] = useState(true);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showLogoutAllModal, setShowLogoutAllModal] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(
        DASHBOARD_STATE_KEY,
        JSON.stringify({ tab: activeTab, packageId: selectedPackageId })
      );
    } catch {
      // Ignore storage errors
    }
  }, [activeTab, selectedPackageId]);

  useEffect(() => {
    if (standaloneMonitoring) {
      setActiveTab('monitoring');
      if (standalonePackageId && packages.some((p) => p.id === standalonePackageId)) {
        setSelectedPackageId(standalonePackageId);
      }
      return;
    }
    const hashTab = parseDashboardTabFromHash(teacher.role);
    const resolvedTab = hashTab ?? activeTab;
    const targetHash = getDashboardHash(resolvedTab);
    if (window.location.hash !== targetHash && !isOverlayHistoryState(window.history.state)) {
      window.history.replaceState(
        { ...buildNonOverlayState(window.history.state), __examflowTab: resolvedTab },
        '',
        targetHash
      );
    }
    if (hashTab && hashTab !== activeTab) {
      setActiveTab(hashTab);
    }
  }, [teacher.role, standaloneMonitoring, standalonePackageId]);

  useEffect(() => {
    function syncTabFromHash() {
      const hashTab = parseDashboardTabFromHash(teacher.role);
      if (hashTab) {
        setActiveTab(hashTab);
      }
    }
    window.addEventListener('hashchange', syncTabFromHash);
    window.addEventListener('popstate', syncTabFromHash);
    return () => {
      window.removeEventListener('hashchange', syncTabFromHash);
      window.removeEventListener('popstate', syncTabFromHash);
    };
  }, [teacher.role]);

  function navigateToTab(nextTab: DashboardTab) {
    const allowed = getAllowedTabs(teacher.role);
    const safeTab = allowed.includes(nextTab) ? nextTab : 'packages';
    const targetHash = getDashboardHash(safeTab);

    if (safeTab !== activeTab || window.location.hash !== targetHash) {
      if (isOverlayHistoryState(window.history.state)) {
        window.history.replaceState(
          { ...buildNonOverlayState(window.history.state), __examflowTab: safeTab },
          '',
          targetHash
        );
      } else {
        window.history.pushState(
          { ...buildNonOverlayState(window.history.state), __examflowTab: safeTab },
          '',
          targetHash
        );
      }
    }
    setActiveTab(safeTab);
  }

  useEffect(() => {
    if (!showPasswordModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !passwordSaving) setShowPasswordModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPasswordModal, passwordSaving]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSidebarOpen]);

  useEffect(() => {
    if (!showLogoutAllModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loggingOutAll) setShowLogoutAllModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLogoutAllModal, loggingOutAll]);

  useBackOverlay(mobileSidebarOpen, () => setMobileSidebarOpen(false));
  useBackOverlay(showPasswordModal, () => setShowPasswordModal(false), !passwordSaving);
  useBackOverlay(showLogoutAllModal, () => setShowLogoutAllModal(false), !loggingOutAll);

  function openPasswordModal() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrentPw(false);
    setShowNewPw(false);
    setShowConfirmPw(false);
    setPasswordError(null);
    setPasswordSuccess(null);
    setShowPasswordModal(true);
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (passwordSaving) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setPasswordSaving(true);
    try {
      const res = await teacherApi.changePassword(token, currentPassword, newPassword);
      if (res.token) {
        onTokenRefresh(res.token, res.teacher);
      }
      setShowPasswordModal(false);
      toast.success(res.message || 'Kata sandi berhasil diperbarui.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleLogoutAllDevices() {
    if (loggingOutAll) return;
    setLoggingOutAll(true);
    try {
      const res = await teacherApi.logoutAllDevices(token);
      setShowLogoutAllModal(false);
      onLogout(res.message || 'Semua sesi di seluruh perangkat berhasil diakhiri. Silakan login kembali.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengakhiri sesi di perangkat lain.');
    } finally {
      setLoggingOutAll(false);
    }
  }

  async function loadAll() {
    try {
      const [ctx, pkgRes] = await Promise.all([
        teacherApi.getContext(token),
        teacherApi.getPackages(token),
      ]);
      setAssignments(ctx.assignments);
      setSubjects(ctx.subjects);
      setClasses(ctx.classes);
      setProctorTeachers(ctx.teachers || []);
      setPackages(pkgRes.packages);
      setSelectedPackageId((prev) => {
        if (
          standaloneMonitoring &&
          standalonePackageId &&
          pkgRes.packages.some((p) => p.id === standalonePackageId)
        ) {
          return standalonePackageId;
        }
        if (prev && pkgRes.packages.some((p) => p.id === prev)) return prev;
        return pkgRes.packages[0]?.id ?? null;
      });
    } catch (err) {
      const status = (err as { status?: number } | null)?.status;
      if (status === 401) {
        onLogout(err instanceof Error ? err.message : undefined);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [token]);

  const totalLocked = packages.reduce((acc, p) => acc + (p.locked_count || 0), 0);
  const uniqueSubjects = Array.from(new Set(assignments.map((a) => a.subject_name)));
  const uniqueClasses = Array.from(new Set(assignments.map((a) => a.class_name)));

  const navItems: Array<{ id: DashboardTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'packages', label: 'Paket Ujian', icon: <Layers className="w-4 h-4" /> },
    { id: 'monitoring', label: 'Live Monitoring', icon: <Activity className="w-4 h-4" />, badge: totalLocked > 0 ? totalLocked : undefined },
    { id: 'questions', label: 'Bank Soal', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'students', label: 'Siswa & PIN', icon: <Users className="w-4 h-4" /> },
    { id: 'recap', label: 'Rekap Nilai', icon: <FileSpreadsheet className="w-4 h-4" /> },
    ...(teacher.role === 'ADMIN'
      ? [
          { id: 'admin' as const, label: 'Master Data', icon: <UserCog className="w-4 h-4" /> },
          { id: 'exambro' as const, label: 'API Exambro', icon: <Smartphone className="w-4 h-4" /> },
        ]
      : []),
  ];

  function renderSidebarContent(isMobile: boolean) {
    return (
      <>
        <div className="min-w-0">
          <div className={`${isMobile ? 'px-5 py-4 justify-between' : 'px-6 py-5'} border-b border-slate-200 flex items-center gap-2.5`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
                ExamFlow Pro
              </span>
            </div>
            {isMobile && (
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(false)}
                className="inline-flex items-center justify-center w-10 h-10 -mr-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
                aria-label="Tutup menu navigasi"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="px-5 py-4 border-b border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 truncate">{teacher.name}</div>
              <span className={`text-[10px] font-semibold shrink-0 ${teacher.role === 'ADMIN' ? 'text-blue-700' : 'text-slate-500'}`}>
                {teacher.role === 'ADMIN' ? 'Admin' : 'Guru'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
              {uniqueSubjects.length > 0 ? uniqueSubjects.join(', ') : 'Pengajar'}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
              Kelas: {uniqueClasses.length > 0 ? uniqueClasses.join(', ') : '-'}
            </div>
          </div>

          <nav className="p-3 space-y-1 overflow-x-hidden" aria-label="Menu utama dashboard">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    navigateToTab(item.id);
                    if (isMobile) setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 ${
                    isMobile ? 'min-h-[44px] py-2.5' : 'py-2.5'
                  } text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
                    {item.icon}
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="font-mono text-[11px] font-bold text-red-700 tabular-nums whitespace-nowrap shrink-0">
                      {item.badge} terkunci
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-1.5">
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileSidebarOpen(false);
              openPasswordModal();
            }}
            className={`w-full flex items-center gap-2 px-3 ${
              isMobile ? 'min-h-[44px] py-2.5' : 'py-2'
            } text-xs font-medium text-slate-700 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            Ubah Kata Sandi
          </button>
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileSidebarOpen(false);
              setShowLogoutAllModal(true);
            }}
            className={`w-full flex items-center gap-2 px-3 ${
              isMobile ? 'min-h-[44px] py-2.5' : 'py-2'
            } text-xs font-medium text-slate-700 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
          >
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Keluar Semua Perangkat
          </button>
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileSidebarOpen(false);
              onLogout();
            }}
            className={`w-full flex items-center gap-2 px-3 ${
              isMobile ? 'min-h-[44px] py-2.5' : 'py-2'
            } text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Keluar Akun
          </button>
        </div>
      </>
    );
  }

  if (standaloneMonitoring) {
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              ExamFlow Pro
            </span>
            <span className="text-slate-300 hidden sm:inline shrink-0" aria-hidden="true">/</span>
            <span className="text-xs sm:text-sm font-semibold text-blue-700 truncate">
              Live Monitoring Fokus
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-600 pr-2 border-r border-slate-200">
              <span className="font-semibold text-slate-900">{teacher.name}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                ({teacher.role === 'ADMIN' ? 'Admin' : 'Guru'})
              </span>
            </div>
            <button
              type="button"
              onClick={onExitStandaloneMonitoring}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Dashboard Guru</span>
              <span className="sm:hidden">Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => onLogout()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              title="Keluar Akun"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-5 lg:p-6">
          <div className="max-w-[1600px] w-full mx-auto">
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 space-y-4">
                <div className="h-6 bg-slate-100 rounded w-1/4 animate-pulse" />
                <div className="h-32 bg-slate-100 rounded w-full animate-pulse" />
              </div>
            ) : (
              <LiveMonitoringView
                token={token}
                packages={packages}
                selectedPackageId={selectedPackageId}
                onSelectPackage={(pkgId) => {
                  setSelectedPackageId(pkgId);
                  window.history.replaceState(
                    buildNonOverlayState(window.history.state),
                    '',
                    `#/monitoring?packageId=${pkgId}`
                  );
                }}
                standaloneMode={true}
              />
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="h-dvh overflow-hidden bg-slate-50 flex">
      {/* Fixed Sidebar (256px on desktop) */}
      <aside className="w-64 bg-white border-r border-slate-200 hidden lg:flex flex-col justify-between shrink-0 overflow-x-hidden">
        {renderSidebarContent(false)}
      </aside>

      {/* Tablet & Mobile Slide-over Navigation Sidebar */}
      <div
        className={`fixed inset-0 z-40 bg-slate-900/50 transition-[opacity,visibility] duration-200 lg:hidden ${
          mobileSidebarOpen ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible pointer-events-none'
        }`}
        onClick={() => setMobileSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="mobile-nav-sidebar"
        role={mobileSidebarOpen ? 'dialog' : undefined}
        aria-modal={mobileSidebarOpen ? true : undefined}
        aria-label="Menu navigasi"
        aria-hidden={!mobileSidebarOpen}
        className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col justify-between shadow-xl overflow-y-auto overflow-x-hidden transition-[transform,visibility] duration-200 ease-out lg:hidden ${
          mobileSidebarOpen ? 'translate-x-0 visible' : '-translate-x-full invisible pointer-events-none'
        }`}
      >
        {renderSidebarContent(true)}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-dvh overflow-hidden">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 sm:gap-6 shrink-0">
          <div className="flex items-center gap-2 sm:gap-2.5 text-sm min-w-0 min-h-[36px]">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileSidebarOpen}
              aria-controls="mobile-nav-sidebar"
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 -ml-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <span className="font-semibold text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">Dashboard Guru</span>
            <span className="text-slate-300 hidden sm:inline shrink-0" aria-hidden="true">/</span>
            <span className="font-display font-bold text-slate-900 truncate whitespace-nowrap">{TAB_LABELS[activeTab]}</span>
          </div>

          {teacher.role === 'ADMIN' && (
            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={onOpenStudentPortal}
                className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Portal Ujian Siswa (Exambro)</span>
                <span className="sm:hidden">Portal Siswa</span>
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden scrollbar-stable p-4 sm:p-5 lg:p-6">
          <div className="max-w-7xl w-full mx-auto">
            {loading ? (
              <div className="bg-white border border-slate-200 rounded-xl p-10 space-y-4">
                <div className="h-6 bg-slate-100 rounded w-1/4 animate-pulse" />
                <div className="h-32 bg-slate-100 rounded w-full animate-pulse" />
              </div>
            ) : (
              <>
              {activeTab === 'packages' && (
                <PackagesView
                  token={token}
                  teacherRole={teacher.role}
                  packages={packages}
                  assignments={assignments}
                  subjects={subjects}
                  classes={classes}
                  teachers={proctorTeachers}
                  onRefresh={loadAll}
                  onOpenMonitoring={(pkgId) => {
                    setSelectedPackageId(pkgId);
                    navigateToTab('monitoring');
                  }}
                  onOpenQuestions={(pkgId) => {
                    setSelectedPackageId(pkgId);
                    navigateToTab('questions');
                  }}
                  onOpenRecap={(pkgId) => {
                    setSelectedPackageId(pkgId);
                    navigateToTab('recap');
                  }}
                />
              )}

              {activeTab === 'monitoring' && (
                <LiveMonitoringView
                  token={token}
                  packages={packages}
                  selectedPackageId={selectedPackageId}
                  onSelectPackage={setSelectedPackageId}
                />
              )}

              {activeTab === 'questions' && (
                <QuestionBankView
                  token={token}
                  teacherRole={teacher.role}
                  assignments={assignments}
                  packages={packages}
                  subjects={subjects}
                  classes={classes}
                  selectedPackageId={selectedPackageId}
                  onSelectPackage={setSelectedPackageId}
                  onPackagesChanged={loadAll}
                />
              )}

              {activeTab === 'students' && (
                <StudentsView
                  token={token}
                  classes={classes}
                  teacherRole={teacher.role}
                  onClassesChanged={loadAll}
                />
              )}

              {activeTab === 'recap' && (
                <GradeRecapView
                  token={token}
                  packages={packages}
                  selectedPackageId={selectedPackageId}
                  onSelectPackage={setSelectedPackageId}
                />
              )}

              {activeTab === 'exambro' && teacher.role === 'ADMIN' && (
                <ExambroDocsView
                  token={token}
                  assignments={assignments}
                  subjects={subjects}
                  classes={classes}
                  onRefreshContext={loadAll}
                />
              )}

              {activeTab === 'admin' && teacher.role === 'ADMIN' && (
                <AdminManagementView
                  token={token}
                  currentTeacherId={teacher.id}
                  subjects={subjects}
                  classes={classes}
                  onContextChanged={loadAll}
                />
              )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Modal Ubah Kata Sandi */}
      {showPasswordModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            const isDirty = Boolean(currentPassword || newPassword || confirmPassword);
            if (e.target === e.currentTarget && !passwordSaving && !isDirty) {
              setShowPasswordModal(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ubah Kata Sandi Akun"
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">Ubah Kata Sandi Akun</h3>
                <p className="text-xs text-slate-500 font-mono mt-0.5">NIP / ID: {teacher.nip}</p>
              </div>
              <button
                type="button"
                disabled={passwordSaving}
                onClick={() => setShowPasswordModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-40 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {passwordError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-700">
                {passwordSuccess}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Saat Ini</label>
                <div className="relative">
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Masukkan kata sandi saat ini"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw((p) => !p)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded cursor-pointer"
                    aria-label={showCurrentPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi Baru</label>
                <div className="relative">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Minimal 6 karakter"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((p) => !p)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded cursor-pointer"
                    aria-label={showNewPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Konfirmasi Kata Sandi Baru</label>
                <div className="relative">
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    placeholder="Ulangi kata sandi baru"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw((p) => !p)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded cursor-pointer"
                    aria-label={showConfirmPw ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={passwordSaving}
                  onClick={() => setShowPasswordModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {passwordSaving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Keluar Semua Perangkat */}
      {showLogoutAllModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !loggingOutAll) {
              setShowLogoutAllModal(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Keluar dari Semua Perangkat"
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl"
          >
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-amber-700" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">Keluar Semua Perangkat</h3>
                  <p className="text-xs text-slate-500 font-mono mt-0.5">NIP / ID: {teacher.nip}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={loggingOutAll}
                onClick={() => setShowLogoutAllModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-40 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Tutup modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-5">
              Tindakan ini akan mengakhiri seluruh sesi login aktif akun Anda di perangkat lain (laptop, tablet, maupun HP), termasuk sesi yang sedang Anda gunakan sekarang. Anda perlu masuk kembali setelahnya.
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loggingOutAll}
                onClick={() => setShowLogoutAllModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loggingOutAll}
                onClick={handleLogoutAllDevices}
                className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {loggingOutAll ? 'Memproses...' : 'Ya, Keluar Semua Perangkat'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
