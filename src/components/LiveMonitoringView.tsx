import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Unlock,
  RefreshCw,
  Clock,
  CheckCircle2,
  CircleDashed,
  PlayCircle,
  Wifi,
  AlertTriangle,
  Search,
  Smartphone,
  CheckSquare,
  X,
  Eye,
  EyeOff,
  Copy,
  Check,
  Maximize2,
  ExternalLink,
  QrCode,
  Power,
} from 'lucide-react';
import { teacherApi } from '../api';
import { isSupabaseMode } from '../lib/supabase';
import { subscribeTeacherMonitoring } from '../realtimeClient';
import { useToast } from './ToastProvider';
import { ConfirmModal } from './ConfirmModal';
import { useBackOverlay } from '../hooks/useBackOverlay';
import type {
  ExamPackage,
  MonitoringPayload,
  MonitoringStudentRow,
  QrPayloadResponse,
  SessionStatus,
} from '../types';

interface LiveMonitoringViewProps {
  token: string;
  packages: ExamPackage[];
  selectedPackageId: number | null;
  onSelectPackage: (id: number) => void;
  standaloneMode?: boolean;
}

type PendingSessionAction = {
  sessionId: number;
  type: 'unlock' | 'reset-device' | 'force-submit' | 'extend-time';
  studentName: string;
  nis: string;
  violationCount?: number;
  maxViolationsAllowed?: number;
  remainingSeconds?: number | null;
};

function formatDuration(seconds: number | null): string {
  if (seconds === null || seconds < 0) return '-';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatTime(ms: number | null): string {
  if (!ms) return '-';
  return new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const LiveMonitoringView: React.FC<LiveMonitoringViewProps> = ({
  token,
  packages,
  selectedPackageId,
  onSelectPackage,
  standaloneMode = false,
}) => {
  const activePkgId = selectedPackageId || packages[0]?.id || null;
  const activePkg = packages.find((p) => p.id === activePkgId) || null;
  const [data, setData] = useState<MonitoringPayload | null>(null);
  const isProctorOnly = (data?.package.accessRole || activePkg?.access_role) === 'PROCTOR';
  const isPkgActive = data ? Boolean(data.package.isActive) : activePkg?.is_active === 1;
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [busySessionId, setBusySessionId] = useState<number | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [qrModalData, setQrModalData] = useState<QrPayloadResponse | null>(null);
  const [copiedQrField, setCopiedQrField] = useState<'token' | 'link' | null>(null);
  const [showToken, setShowToken] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);
  const [showTokenModal, setShowTokenModal] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingSessionAction | null>(null);
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | SessionStatus>('ALL');
  const [liveAlert, setLiveAlert] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function fetchMonitoring(pkgId: number, silent = false) {
    if (!silent) setLoading(true);
    try {
      const payload = await teacherApi.getMonitoring(token, pkgId);
      setData(payload);
      setLastSyncedAt(Date.now());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status monitoring.');
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function handleManualRefresh() {
    if (!activePkgId || refreshing) return;
    setRefreshing(true);
    await fetchMonitoring(activePkgId, true);
    setRefreshing(false);
  }

  // Initial load + 5s polling resilience + 1s local countdown tick for active students
  useEffect(() => {
    if (!activePkgId) return;
    setPendingAction(null);
    setQrModalData(null);
    setCopiedQrField(null);
    setShowToken(false);
    setShowTokenModal(false);
    setCopiedToken(false);
    fetchMonitoring(activePkgId);

    const pollInterval = setInterval(() => {
      fetchMonitoring(activePkgId, true);
    }, 5000);

    const tickInterval = setInterval(() => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          students: prev.students.map((st) =>
            st.status === 'IN_PROGRESS' && st.remainingSeconds !== null && st.remainingSeconds > 0
              ? { ...st, remainingSeconds: st.remainingSeconds - 1 }
              : st
          ),
        };
      });
    }, 1000);

    return () => {
      clearInterval(pollInterval);
      clearInterval(tickInterval);
    };
  }, [activePkgId]);

  useEffect(() => {
    if (!isPkgActive) {
      setShowToken(false);
      setShowTokenModal(false);
      setQrModalData(null);
    }
  }, [isPkgActive]);

  // Real-time WebSocket / Supabase Realtime subscription
  useEffect(() => {
    if (!activePkgId) return;
    return subscribeTeacherMonitoring(
      activePkgId,
      (msg) => {
        if (!msg.packageId || msg.packageId === activePkgId) {
          if (msg.type === 'violation:alert' && msg.payload) {
            setLiveAlert(
              `PERINGATAN PELANGGARAN: ${msg.payload.studentName} (${msg.payload.nis}) terkunci otomatis (${msg.payload.violationType}).`
            );
          }
          fetchMonitoring(activePkgId, true);
        }
      },
      (connected) => setWsConnected(connected)
    );
  }, [activePkgId]);

  useBackOverlay(
    Boolean(pendingAction || showTokenModal || qrModalData),
    () => {
      setPendingAction(null);
      setShowTokenModal(false);
      setQrModalData(null);
    },
    busySessionId === null && !qrLoading
  );

  useEffect(() => {
    if (!pendingAction && !showTokenModal && !qrModalData) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && busySessionId === null && !qrLoading) {
        setPendingAction(null);
        setShowTokenModal(false);
        setQrModalData(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingAction, showTokenModal, qrModalData, busySessionId, qrLoading]);

  function requestSessionAction(student: MonitoringStudentRow, type: PendingSessionAction['type']) {
    if (!student.sessionId || busySessionId !== null) return;
    setPendingAction({
      sessionId: student.sessionId,
      type,
      studentName: student.name,
      nis: student.nis,
      violationCount: student.violationCount,
      maxViolationsAllowed: student.maxViolationsAllowed,
      remainingSeconds: student.remainingSeconds,
    });
  }

  async function handleExecutePendingAction() {
    if (!pendingAction || !activePkgId || busySessionId !== null) return;
    const { sessionId, type, studentName } = pendingAction;
    setBusySessionId(sessionId);
    try {
      if (type === 'unlock') {
        await teacherApi.unlockSession(token, sessionId);
        setLiveAlert(null);
        toast.success(`Sesi ujian ${studentName} berhasil dibuka kembali (+2 batas pelanggaran).`);
      } else if (type === 'reset-device') {
        await teacherApi.resetSessionDevice(token, sessionId);
        toast.success(
          `Perangkat untuk ${studentName} telah diputus. Siswa kini dapat login ulang di HP baru dengan progres jawaban tetap tersimpan.`
        );
      } else if (type === 'force-submit') {
        const res = await teacherApi.forceSubmitSession(token, sessionId);
        toast.success(
          res.score === null || isProctorOnly
            ? `Ujian ${studentName} berhasil diselesaikan paksa oleh pengawas.`
            : `Ujian ${studentName} berhasil diselesaikan paksa oleh pengawas (Nilai akhir: ${res.score}, Benar: ${res.correctCount}/${res.totalQuestions}).`
        );
      } else if (type === 'extend-time') {
        const res = await teacherApi.extendSessionTime(token, sessionId, 10);
        toast.success(
          `Waktu ujian ${studentName} berhasil ditambah +${res.extraMinutes} menit.`
        );
      }
      setPendingAction(null);
      await fetchMonitoring(activePkgId, true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menjalankan aksi pengawas.');
    } finally {
      setBusySessionId(null);
    }
  }

  async function handleOpenQr() {
    if (!activePkgId || qrLoading || !isPkgActive) return;
    setQrLoading(true);
    try {
      const portalBaseUrl = `${window.location.origin}${window.location.pathname}`;
      const qrPayload = await teacherApi.getPackageQr(token, activePkgId, portalBaseUrl);
      setCopiedQrField(null);
      setQrModalData(qrPayload);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat QR Code paket ujian.');
    } finally {
      setQrLoading(false);
    }
  }

  async function handleCopyQrValue(value: string, field: 'token' | 'link') {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedQrField(field);
      toast.success(field === 'token' ? `Token ${value} berhasil disalin.` : 'Link ruang soal berhasil disalin.');
      window.setTimeout(() => setCopiedQrField((prev) => (prev === field ? null : prev)), 1800);
    } catch {
      toast.error('Gagal menyalin ke clipboard.');
    }
  }

  async function handleCopyExamToken() {
    const code = data?.package.currentToken;
    if (!code || !isPkgActive) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedToken(true);
      toast.success(`Token ${code} berhasil disalin.`);
      window.setTimeout(() => setCopiedToken(false), 1800);
    } catch {
      toast.error('Gagal menyalin token ke clipboard.');
    }
  }

  const allStudents = data?.students || [];
  const lockedStudents = allStudents.filter((s) => s.status === 'LOCKED_VIOLATION');
  const inProgressCount = allStudents.filter((s) => s.status === 'IN_PROGRESS').length;
  const submittedCount = allStudents.filter((s) => s.status === 'SUBMITTED').length;
  const notStartedCount = allStudents.filter((s) => s.status === 'NOT_STARTED').length;

  const filteredStudents = allStudents.filter((st) => {
    if (statusFilter !== 'ALL' && st.status !== statusFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return (
        st.name.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        (st.deviceId || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  function toggleStatusCard(target: SessionStatus) {
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
  }

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-lg font-bold text-slate-900">Live Monitoring Pengawas</h2>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                wsConnected ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
              {wsConnected
                ? isSupabaseMode
                  ? 'Realtime Cloud Terhubung'
                  : 'WebSocket Terhubung'
                : 'Polling Sinkron'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Pantau progres pengerjaan, buka kunci pelanggaran, izinkan ganti perangkat, tambah waktu, atau selesaikan sesi siswa secara langsung.
          </p>
          {data && (
            <p className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>
                Guru Mapel: <strong className="text-slate-700">{data.package.teacherName || '-'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Pengawas: <strong className="text-slate-700">{data.package.proctorName || 'Belum ditugaskan'}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  isPkgActive ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <Power className="w-3 h-3 shrink-0" aria-hidden="true" />
                {isPkgActive ? 'Paket Aktif' : 'Paket Nonaktif'}
              </span>
              {isProctorOnly && (
                <span className="font-semibold text-blue-700">· Mode Tugas Mengawas</span>
              )}
            </p>
          )}
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center xl:items-end justify-between gap-2.5 xl:gap-2 pt-3 border-t border-slate-100">
          <div className="w-full xl:w-auto xl:flex-1 min-w-0 flex flex-col gap-1">
            <label
              htmlFor="monitoring-package-select"
              className="text-[11px] font-semibold text-slate-600"
            >
              Pilih Paket Ujian
            </label>
            <select
              id="monitoring-package-select"
              aria-label="Pilih Paket Ujian Dipantau"
              value={activePkgId || ''}
              onChange={(e) => onSelectPackage(Number(e.target.value))}
              className="w-full sm:min-w-[220px] sm:max-w-[380px] px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800 truncate"
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.class_name})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-end gap-2 sm:gap-1.5 w-full xl:w-auto max-w-full min-w-0 xl:shrink-0">
            <div className="flex flex-col items-start gap-1">
              <span className="text-[11px] font-semibold text-slate-600">
                Refresh Data Manual
              </span>
              <div className="relative group">
                <button
                  type="button"
                  disabled={!activePkgId || refreshing}
                  onClick={handleManualRefresh}
                  aria-label="Refresh data monitoring manual"
                  aria-describedby="monitoring-refresh-tooltip"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-700' : 'text-slate-600'}`} />
                  <span className="font-mono tabular-nums">
                    {lastSyncedAt ? formatTime(lastSyncedAt) : '--.--.--'}
                  </span>
                </button>

                <div
                  id="monitoring-refresh-tooltip"
                  role="tooltip"
                  className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 z-30 w-64 sm:w-72 rounded-xl bg-slate-900 text-white p-3 shadow-xl border border-slate-700 text-left"
                >
                  <div className="text-[11px] font-bold text-emerald-300">
                    Auto-update tiap 5 detik &amp; instan
                  </div>
                  <p className="text-[11px] text-slate-200 leading-relaxed mt-1">
                    Data otomatis diperbarui setiap <strong className="text-white">5 detik</strong> dan langsung instan saat ada pelanggaran atau siswa selesai. Klik tombol ini jika ingin menyegarkan secara manual sekarang.
                  </p>
                  {lastSyncedAt && (
                    <div className="mt-1.5 pt-1.5 border-t border-slate-700/80 text-[10px] font-mono text-slate-300 tabular-nums">
                      Terakhir sinkron: {formatTime(lastSyncedAt)}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {data && (
              <div
                title={
                  !isPkgActive
                    ? 'Aktifkan paket ujian terlebih dahulu untuk melihat token'
                    : undefined
                }
                className={`flex flex-wrap items-center gap-1.5 max-w-full min-w-0 px-3 py-1.5 min-h-[38px] sm:min-h-0 bg-slate-100 rounded-lg text-xs transition-opacity ${
                  !isPkgActive ? 'opacity-60 cursor-not-allowed' : ''
                }`}
              >
                <span className="text-slate-500">Token:</span>
                <span className="font-mono font-bold text-slate-900 tracking-wider tabular-nums min-w-[56px] text-center">
                  {isPkgActive && showToken ? data.package.currentToken : '••••••'}
                </span>
                <button
                  type="button"
                  disabled={!isPkgActive}
                  onClick={() => setShowToken((prev) => !prev)}
                  className="p-1 text-blue-700 hover:bg-blue-100/70 disabled:text-slate-400 disabled:hover:bg-transparent disabled:pointer-events-none rounded transition-colors cursor-pointer"
                  title={
                    !isPkgActive
                      ? 'Aktifkan paket ujian terlebih dahulu untuk melihat token'
                      : showToken
                        ? 'Sembunyikan token ujian'
                        : 'Tampilkan token ujian'
                  }
                  aria-label={
                    !isPkgActive
                      ? 'Token nonaktif karena paket ujian belum diaktifkan'
                      : showToken
                        ? 'Sembunyikan token ujian'
                        : 'Tampilkan token ujian'
                  }
                >
                  {isPkgActive && showToken ? (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                  )}
                </button>
                {isPkgActive && showToken && (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyExamToken}
                      className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                      title="Salin token ujian"
                      aria-label="Salin token ujian"
                    >
                      {copiedToken ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTokenModal(true)}
                      className="p-1 text-slate-500 hover:text-blue-700 hover:bg-blue-100/70 rounded transition-colors cursor-pointer"
                      title="Perbesar tampilan token"
                      aria-label="Perbesar tampilan token"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            )}

            {data && (
              <span
                title={
                  isPkgActive
                    ? 'Tampilkan QR Code & link ruang soal paket ujian ini untuk dipindai siswa'
                    : 'Aktifkan paket ujian terlebih dahulu untuk menampilkan QR Code'
                }
                className={!isPkgActive ? 'cursor-not-allowed' : ''}
              >
                <button
                  type="button"
                  disabled={!activePkgId || qrLoading || !isPkgActive}
                  onClick={handleOpenQr}
                  aria-label={
                    isPkgActive
                      ? 'Tampilkan QR Code paket ujian'
                      : 'Tampilkan QR nonaktif karena paket ujian belum diaktifkan'
                  }
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 disabled:pointer-events-none rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0 text-blue-700" aria-hidden="true" />
                  <span>{qrLoading ? 'Memuat QR...' : 'Tampilkan QR'}</span>
                </button>
              </span>
            )}

            {!standaloneMode && (
              <a
                href={`#/monitoring${activePkgId ? `?packageId=${activePkgId}` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                title="Buka tampilan fokus Live Monitoring di tab baru tanpa sidebar dengan Log Pelanggaran di kanan"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Buka di Tab Baru</span>
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Prominent Locked Violation Alert Banner */}
      {(lockedStudents.length > 0 || liveAlert) && (
        <div className="bg-red-50 border border-red-300 rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-bold text-red-900">
                Peringatan Pelanggaran: {lockedStudents.length} Sesi Siswa Terkunci
              </h3>
              <p className="text-xs text-red-800 mt-0.5">
                {liveAlert ||
                  `Siswa melebihi batas pelanggaran APK Exambro (${lockedStudents.map((s) => s.name).join(', ')}). Verifikasi kondisi siswa sebelum membuka kunci.`}
              </p>
            </div>
          </div>
          {lockedStudents.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:max-w-[55%] min-w-0">
              {lockedStudents.slice(0, 3).map((locked) => (
                <button
                  key={locked.studentId}
                  type="button"
                  disabled={busySessionId === locked.sessionId}
                  onClick={() => requestSessionAction(locked, 'unlock')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Buka {locked.name.split(' ')[0]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-700 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-600 hover:text-red-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-column Interactive Summary Strip (click to filter) */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => toggleStatusCard('NOT_STARTED')}
            className={`text-left bg-white border rounded-xl p-3.5 sm:p-4 transition-all cursor-pointer ${
              statusFilter === 'NOT_STARTED' ? 'border-slate-900 ring-2 ring-slate-900/10' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs text-slate-500">Belum Mulai</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-slate-800 mt-1 tabular-nums">{notStartedCount}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleStatusCard('IN_PROGRESS')}
            className={`text-left bg-white border rounded-xl p-3.5 sm:p-4 transition-all cursor-pointer ${
              statusFilter === 'IN_PROGRESS' ? 'border-blue-700 ring-2 ring-blue-700/15' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs text-slate-500">Sedang Mengerjakan</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-blue-700 mt-1 tabular-nums">{inProgressCount}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleStatusCard('LOCKED_VIOLATION')}
            className={`text-left bg-white border rounded-xl p-3.5 sm:p-4 transition-all cursor-pointer ${
              statusFilter === 'LOCKED_VIOLATION' ? 'border-red-700 ring-2 ring-red-700/15' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs text-slate-500">Terkunci Pelanggaran</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-red-700 mt-1 tabular-nums">{lockedStudents.length}</div>
          </button>
          <button
            type="button"
            onClick={() => toggleStatusCard('SUBMITTED')}
            className={`text-left bg-white border rounded-xl p-3.5 sm:p-4 transition-all cursor-pointer ${
              statusFilter === 'SUBMITTED' ? 'border-emerald-700 ring-2 ring-emerald-700/15' : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-xs text-slate-500">Selesai / Dikumpulkan</div>
            <div className="font-mono text-xl sm:text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{submittedCount}</div>
          </button>
        </div>
      )}

      <div className={standaloneMode ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : 'space-y-6'}>
        {/* Student Live Status Table */}
        <div
          className={`${
            standaloneMode ? 'lg:col-span-8 xl:col-span-9' : ''
          } bg-white border border-slate-200 rounded-xl overflow-hidden`}
        >
          <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Daftar Peserta Kelas {data?.package.className || ''}
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {data ? `Menampilkan ${filteredStudents.length} dari ${allStudents.length} siswa` : ''}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-48">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama / NIS..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Hapus pencarian"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <select
                aria-label="Filter Status Peserta"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | SessionStatus)}
                className="w-full sm:w-auto px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Semua Status</option>
                <option value="LOCKED_VIOLATION">Terkunci Pelanggaran</option>
                <option value="IN_PROGRESS">Sedang Mengerjakan</option>
                <option value="NOT_STARTED">Belum Mulai</option>
                <option value="SUBMITTED">Selesai</option>
              </select>
              {(statusFilter !== 'ALL' || searchQuery.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setSearchQuery('');
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-slate-100">
            {loading && !data ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                Memuat status peserta...
              </div>
            ) : filteredStudents.length === 0 ? (
              <div className="py-8 px-4 text-center text-xs text-slate-500">
                Tidak ada peserta yang cocok dengan pencarian/filter.
              </div>
            ) : (
              filteredStudents.map((st) => {
                const isBusy = st.sessionId !== null && busySessionId === st.sessionId;
                const canControlSession =
                  st.sessionId !== null &&
                  (st.status === 'IN_PROGRESS' || st.status === 'LOCKED_VIOLATION');

                return (
                  <div
                    key={st.studentId}
                    className={`p-4 space-y-3 ${
                      st.status === 'LOCKED_VIOLATION' ? 'bg-red-50/70' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 truncate">{st.name}</div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums truncate">
                          {st.nis}
                          {st.deviceId ? ` · ${st.deviceId}` : ''}
                        </div>
                      </div>
                      <div className="text-[11px] shrink-0">
                        {st.status === 'LOCKED_VIOLATION' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Terkunci
                          </span>
                        )}
                        {st.status === 'IN_PROGRESS' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                            <PlayCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Ujian
                          </span>
                        )}
                        {st.status === 'SUBMITTED' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            {isProctorOnly || st.score === null ? 'Selesai' : `Nilai ${st.score}`}
                          </span>
                        )}
                        {st.status === 'NOT_STARTED' && (
                          <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                            <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            Belum Mulai
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-2 text-center">
                      <div>
                        <div className="text-[10px] text-slate-400">Mulai</div>
                        <div className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums mt-0.5">
                          {formatTime(st.startedAt)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Progres</div>
                        <div className="font-mono text-[11px] font-semibold text-slate-800 tabular-nums mt-0.5">
                          {st.answeredCount}/{st.totalQuestions}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Sisa</div>
                        <div className="font-mono text-[11px] font-semibold text-slate-900 tabular-nums mt-0.5">
                          {st.status === 'IN_PROGRESS' || st.status === 'LOCKED_VIOLATION'
                            ? formatDuration(st.remainingSeconds)
                            : '-'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-slate-400">Langgar</div>
                        <div
                          className={`font-mono text-[11px] tabular-nums mt-0.5 ${
                            st.violationCount > 0 ? 'font-bold text-red-700' : 'text-slate-500'
                          }`}
                        >
                          {st.violationCount}/{st.maxViolationsAllowed}
                        </div>
                      </div>
                    </div>

                    {canControlSession && st.sessionId && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {st.status === 'LOCKED_VIOLATION' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => requestSessionAction(st, 'unlock')}
                            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors cursor-pointer"
                          >
                            <Unlock className="w-3.5 h-3.5 shrink-0" />
                            Buka Kunci
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => requestSessionAction(st, 'extend-time')}
                          className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          +10m
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => requestSessionAction(st, 'reset-device')}
                          className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <Smartphone className="w-3.5 h-3.5 shrink-0" />
                          Ganti HP
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => requestSessionAction(st, 'force-submit')}
                          className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors cursor-pointer"
                        >
                          <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                          Selesai
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Tablet & Desktop Table (md+) */}
          <div className="hidden md:block">
            <div className="flex lg:hidden items-center justify-between px-4 py-2 bg-slate-50/80 border-b border-slate-200 text-[11px] text-slate-500">
              <span>Kolom kendali pengawas tetap tersemat di kanan; geser tabel untuk melihat detail waktu</span>
              <span className="font-mono" aria-hidden="true">→</span>
            </div>
            <div className="overflow-auto max-h-[68vh] scrollbar-stable">
              <table className="w-full min-w-[760px] lg:min-w-0 text-left border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-50 shadow-[0_1px_0_0_rgb(226,232,240)]">
                  <tr className="text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pl-4 pr-3 whitespace-nowrap">Siswa</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">Status</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">Mulai</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">Progres</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">Sisa</th>
                    <th className="py-3 px-2.5 whitespace-nowrap">Langgar</th>
                    <th className="py-3 pl-2.5 pr-4 text-right whitespace-nowrap sticky right-0 z-30 bg-slate-50 shadow-[-6px_0_10px_-8px_rgba(15,23,42,0.16)] lg:shadow-none">
                      Kendali Pengawas
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading && !data ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Memuat status peserta...
                      </td>
                    </tr>
                  ) : filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        Tidak ada peserta yang cocok dengan pencarian/filter.
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st) => {
                      const isBusy = st.sessionId !== null && busySessionId === st.sessionId;
                      const canControlSession =
                        st.sessionId !== null &&
                        (st.status === 'IN_PROGRESS' || st.status === 'LOCKED_VIOLATION');
                      const isLocked = st.status === 'LOCKED_VIOLATION';

                      return (
                        <tr
                          key={st.studentId}
                          className={`group ${isLocked ? 'bg-red-50/70' : 'hover:bg-slate-50/80'}`}
                        >
                          <td className="py-2.5 pl-4 pr-3 max-w-[240px]">
                            <div className="font-semibold text-slate-900 truncate" title={st.name}>
                              {st.name}
                            </div>
                            <div
                              className="font-mono text-[11px] text-slate-500 tabular-nums truncate"
                              title={st.deviceId ? `${st.nis} · ${st.deviceId}` : st.nis}
                            >
                              {st.nis}
                              {st.deviceId ? ` · ${st.deviceId}` : ''}
                            </div>
                          </td>

                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {isLocked && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-red-700">
                                <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                Terkunci Pelanggaran
                              </span>
                            )}
                            {st.status === 'IN_PROGRESS' && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700">
                                <PlayCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                Sedang Mengerjakan
                              </span>
                            )}
                            {st.status === 'SUBMITTED' && (
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                {isProctorOnly || st.score === null ? 'Selesai' : `Selesai (Nilai ${st.score})`}
                              </span>
                            )}
                            {st.status === 'NOT_STARTED' && (
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-500">
                                <CircleDashed className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                Belum Mulai
                              </span>
                            )}
                          </td>

                          <td className="py-2.5 px-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                            {formatTime(st.startedAt)}
                          </td>

                          <td className="py-2.5 px-2.5 font-mono text-slate-800 tabular-nums whitespace-nowrap">
                            {st.answeredCount}/{st.totalQuestions}
                          </td>

                          <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                            {st.status === 'IN_PROGRESS' || isLocked ? (
                              <span className="inline-flex items-center gap-1 text-slate-900 font-semibold">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                {formatDuration(st.remainingSeconds)}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>

                          <td className="py-2.5 px-2.5 font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={
                                st.violationCount > 0 ? 'font-bold text-red-700' : 'text-slate-500'
                              }
                            >
                              {st.violationCount}/{st.maxViolationsAllowed}
                            </span>
                          </td>

                          <td
                            className={`py-2.5 pl-2.5 pr-4 text-right whitespace-nowrap sticky right-0 z-10 shadow-[-6px_0_10px_-8px_rgba(15,23,42,0.16)] lg:shadow-none ${
                              isLocked ? 'bg-red-50' : 'bg-white group-hover:bg-slate-50'
                            }`}
                          >
                            {canControlSession && st.sessionId ? (
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {isLocked && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => requestSessionAction(st, 'unlock')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                    title="Buka kunci sesi (+2 toleransi pelanggaran)"
                                  >
                                    <Unlock className="w-3 h-3" />
                                    Buka Kunci
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => requestSessionAction(st, 'extend-time')}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  title="Tambah waktu ujian +10 menit"
                                >
                                  <Clock className="w-3 h-3" />
                                  +10m
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => requestSessionAction(st, 'reset-device')}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  title="Putus HP lama & izinkan siswa login di HP baru"
                                >
                                  <Smartphone className="w-3 h-3" />
                                  Ganti HP
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => requestSessionAction(st, 'force-submit')}
                                  className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                                  title="Paksa selesaikan & hitung nilai ujian sekarang"
                                >
                                  <CheckSquare className="w-3 h-3" />
                                  Selesai
                                </button>
                              </div>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Recent Violation Event Log (Right column in standalone mode, below table in dashboard mode) */}
        <div
          className={`${
            standaloneMode ? 'lg:col-span-4 xl:col-span-3 lg:sticky lg:top-4' : ''
          } bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col`}
        >
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Log Pelanggaran Exambro
                {data && data.recentViolations.length > 0 && (
                  <span className="ml-2 text-xs font-mono font-semibold text-red-700 tabular-nums">
                    ({data.recentViolations.length})
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Catatan keluar aplikasi / pindah fokus / lepas lock task
              </p>
            </div>
          </div>

          <div className={standaloneMode ? 'max-h-[70vh] overflow-y-auto' : 'max-h-[340px] overflow-y-auto'}>
            {!data || data.recentViolations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Belum ada catatan pelanggaran pada paket ujian ini.
              </div>
            ) : standaloneMode ? (
              <div className="divide-y divide-slate-100">
                {data.recentViolations.map((v) => (
                  <div key={v.id} className="p-3.5 bg-white space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 truncate">{v.student_name}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                        {formatTime(v.created_at)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono font-semibold text-red-700">{v.violation_type}</div>
                    <p className="text-xs text-slate-600">{v.detail}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-slate-100">
                {data.recentViolations.map((v) => (
                  <div key={v.id} className="p-4 bg-white space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{v.student_name}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">{formatTime(v.created_at)}</span>
                    </div>
                    <div className="text-[11px] font-mono font-semibold text-red-700">{v.violation_type}</div>
                    <p className="text-xs text-slate-600">{v.detail}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Large Token Display Modal */}
      {showTokenModal && data && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowTokenModal(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Token Masuk Ujian"
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-xl text-center space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="text-left min-w-0">
                <h3 className="font-display text-base font-bold text-slate-900">Token Masuk Ujian</h3>
                <p className="text-xs text-slate-500 truncate mt-0.5">
                  {data.package.title} ({data.package.className})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTokenModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="Tutup tampilan token"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-6 px-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Kode Token Aktif
              </div>
              <div className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.22em] text-blue-700 select-all">
                {data.package.currentToken}
              </div>
            </div>

            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyExamToken}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
              >
                {copiedToken ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedToken ? 'Tersalin' : 'Salin Token'}
              </button>
              <button
                type="button"
                onClick={() => setShowTokenModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Package QR Code Modal */}
      {qrModalData && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQrModalData(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`QR Code ${qrModalData.title}`}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-5 max-h-[92vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 mb-2.5">
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500">
                  {qrModalData.subjectName} · Kelas {qrModalData.className}
                  {qrModalData.examDate ? ` · ${qrModalData.examDate}` : ''}
                </p>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 mt-0.5 truncate">
                  {qrModalData.title}
                </h3>
                {(qrModalData.teacherName || qrModalData.proctorName) && (
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {qrModalData.teacherName ? `Guru: ${qrModalData.teacherName}` : ''}
                    {qrModalData.teacherName && qrModalData.proctorName ? ' · ' : ''}
                    {qrModalData.proctorName ? `Pengawas: ${qrModalData.proctorName}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQrModalData(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="Tutup modal QR Code"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!qrModalData.isActive && (
              <div className="mb-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-800">
                Paket ujian ini sedang nonaktif. Siswa baru bisa masuk setelah paket diaktifkan di menu Paket Ujian.
              </div>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col items-center">
              <img
                src={qrModalData.qrDataUrl}
                alt={`QR Code untuk ${qrModalData.title}`}
                className="w-44 h-44 rounded-lg bg-white p-1.5 border border-slate-200"
                referrerPolicy="no-referrer"
              />

              <div className="mt-2.5 w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 flex items-center justify-between gap-2.5">
                <div>
                  <div className="text-[10px] font-medium text-slate-500">Token Ujian (Ketik Manual)</div>
                  <div className="font-mono text-xl font-bold tracking-widest text-slate-900 tabular-nums">
                    {qrModalData.currentToken}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyQrValue(qrModalData.currentToken, 'token')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedQrField === 'token' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedQrField === 'token' ? 'Tersalin' : 'Salin Token'}
                </button>
              </div>

              <p className="text-[11px] font-semibold text-slate-800 mt-2 text-center">
                Pindai QR untuk Membuka Langsung Ruang Soal Siswa
              </p>
              <p className="text-[11px] text-slate-500 text-center mt-0.5 leading-snug">
                Token terisi otomatis setelah pindai QR. Siswa cukup memasukkan NIS dan PIN Semester.
              </p>
            </div>

            <div className="mt-3 space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">Link Langsung Ruang Soal Siswa</div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={qrModalData.studentExamUrl}
                  className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-700 truncate"
                />
                <button
                  type="button"
                  onClick={() => handleCopyQrValue(qrModalData.studentExamUrl, 'link')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedQrField === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedQrField === 'link' ? 'Tersalin' : 'Salin Link'}
                </button>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setQrModalData(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Proctor Session Action Confirmation Modal */}
      <ConfirmModal
        open={Boolean(pendingAction)}
        tone={
          pendingAction?.type === 'force-submit'
            ? 'danger'
            : pendingAction?.type === 'unlock'
              ? 'warning'
              : 'primary'
        }
        icon={
          pendingAction?.type === 'unlock' ? (
            <Unlock className="w-4 h-4 text-amber-700" aria-hidden="true" />
          ) : pendingAction?.type === 'reset-device' ? (
            <Smartphone className="w-4 h-4 text-blue-700" aria-hidden="true" />
          ) : pendingAction?.type === 'extend-time' ? (
            <Clock className="w-4 h-4 text-blue-700" aria-hidden="true" />
          ) : (
            <CheckSquare className="w-4 h-4 text-red-600" aria-hidden="true" />
          )
        }
        title={
          pendingAction?.type === 'unlock'
            ? 'Buka Kunci Sesi Siswa?'
            : pendingAction?.type === 'reset-device'
              ? 'Izinkan Siswa Ganti Perangkat?'
              : pendingAction?.type === 'extend-time'
                ? 'Tambah Waktu Ujian +10 Menit?'
                : 'Paksa Selesaikan Ujian Siswa?'
        }
        description={
          pendingAction?.type === 'unlock'
            ? 'Pastikan Anda telah memeriksa perangkat siswa secara langsung. Sesi ujian akan dibuka kembali dan mendapat tambahan +2 toleransi pelanggaran.'
            : pendingAction?.type === 'reset-device'
              ? 'Sesi pada perangkat lama siswa akan diputus agar siswa bisa masuk kembali di HP baru dengan progres jawaban yang sudah tersimpan.'
              : pendingAction?.type === 'extend-time'
                ? 'Sisa waktu pengerjaan siswa pada sesi ujian ini akan ditambah 10 menit secara langsung.'
                : 'Ujian siswa akan langsung dikumpulkan dan dinilai sekarang. Sesi yang sudah diselesaikan tidak dapat dibuka kembali.'
        }
        details={
          pendingAction && (
            <>
              <div className="font-semibold text-slate-900">{pendingAction.studentName}</div>
              <div className="text-slate-600 font-mono tabular-nums">
                NIS: {pendingAction.nis}
                {pendingAction.type === 'unlock' &&
                pendingAction.violationCount !== undefined &&
                pendingAction.maxViolationsAllowed !== undefined
                  ? ` · Pelanggaran: ${pendingAction.violationCount}/${pendingAction.maxViolationsAllowed}`
                  : ''}
                {pendingAction.type === 'extend-time' && pendingAction.remainingSeconds !== undefined
                  ? ` · Sisa Waktu Saat Ini: ${formatDuration(pendingAction.remainingSeconds)}`
                  : ''}
              </div>
            </>
          )
        }
        confirmLabel={
          pendingAction?.type === 'unlock'
            ? 'Ya, Buka Kunci Sesi'
            : pendingAction?.type === 'reset-device'
              ? 'Ya, Izinkan Ganti HP'
              : pendingAction?.type === 'extend-time'
                ? 'Ya, Tambah +10 Menit'
                : 'Ya, Paksa Selesaikan'
        }
        busyLabel="Memproses..."
        busy={busySessionId !== null}
        onConfirm={handleExecutePendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};
