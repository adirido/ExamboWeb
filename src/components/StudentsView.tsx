import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  KeyRound,
  Search,
  X,
  Copy,
  Check,
  Users,
  Upload,
  Download,
  FileSpreadsheet,
  Sparkles,
  Info,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
  Printer,
} from 'lucide-react';
import { teacherApi } from '../api';
import { useToast } from './ToastProvider';
import { ConfirmModal } from './ConfirmModal';
import { useBackOverlay } from '../hooks/useBackOverlay';
import { handleUppercaseChange } from '../utils/inputHelpers';
import type { ClassItem, ImportStudentsResult, StudentRecord } from '../types';

interface StudentsViewProps {
  token: string;
  classes: ClassItem[];
  teacherRole: 'ADMIN' | 'TEACHER';
  onClassesChanged?: () => Promise<void>;
}

function buildTeacherSampleRows(classes: ClassItem[]): string {
  const c1 = classes[0]?.name || '8A';
  const c2 = classes[1]?.name || c1;
  return [
    `20260106,Budi Santoso,${c1}`,
    `20260107,Citra Dewi Lestari,${c2}`,
    `20260108,Dian Kusuma,${c1}`,
    `20260109,Eko Prasetyo,${c2}`,
  ].join('\n');
}

function buildTeacherTemplateCsv(classes: ClassItem[]): string {
  return ['NIS,Nama Lengkap,Kelas', buildTeacherSampleRows(classes)].join('\n');
}

const ADMIN_SAMPLE_ROWS = [
  '20260106,Budi Santoso,7A',
  '20260107,Citra Dewi Lestari,7B,458210',
  '20260108,Dian Kusuma,8A',
  '20260109,Eko Prasetyo,8B,772190',
].join('\n');

const ADMIN_TEMPLATE_CSV = [
  'NIS,Nama Lengkap,Kelas,PIN Semester (Opsional)',
  '20260106,Budi Santoso,7A,',
  '20260107,Citra Dewi Lestari,7B,458210',
  '20260108,Dian Kusuma,8A,',
  '20260109,Eko Prasetyo,8B,772190',
].join('\n');

function generateRandomSixDigits(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function formatPinUpdatedAt(raw: string): string {
  if (!raw) return '-';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  token,
  classes,
  teacherRole,
  onClassesChanged,
}) => {
  const toast = useToast();
  const isAdmin = teacherRole === 'ADMIN';

  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [showPins, setShowPins] = useState(true);
  const [copiedRowId, setCopiedRowId] = useState<number | null>(null);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [studentModalMode, setStudentModalMode] = useState<'single' | 'import'>('single');
  const [revealedPin, setRevealedPin] = useState<{
    nis: string;
    name: string;
    pin: string;
    title: string;
  } | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);

  // Add single student state
  const [nis, setNis] = useState('');
  const [name, setName] = useState('');
  const [classId, setClassId] = useState<number>(classes[0]?.id || 1);
  const [customPin, setCustomPin] = useState('');
  const [saving, setSaving] = useState(false);

  // Admin PIN Edit / Reset Modal state
  const [pinTargetStudent, setPinTargetStudent] = useState<StudentRecord | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pendingPinAction, setPendingPinAction] = useState<
    { mode: 'quick-random' } | { mode: 'manual'; pin?: string } | null
  >(null);
  const [updatingPin, setUpdatingPin] = useState(false);
  const [pinModalError, setPinModalError] = useState<string | null>(null);

  // Import students tab state
  const [importModalTab, setImportModalTab] = useState<'input' | 'result'>('input');
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportStudentsResult | null>(null);
  const [copiedBatchPins, setCopiedBatchPins] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Edit / Delete student state
  const [editTargetStudent, setEditTargetStudent] = useState<StudentRecord | null>(null);
  const [editNis, setEditNis] = useState('');
  const [editName, setEditName] = useState('');
  const [editClassId, setEditClassId] = useState<number>(classes[0]?.id || 1);
  const [editModalError, setEditModalError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleteTargetStudent, setDeleteTargetStudent] = useState<StudentRecord | null>(null);
  const [deletingStudentId, setDeletingStudentId] = useState<number | null>(null);

  // Print participant cards modal state
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printCardHeader, setPrintCardHeader] = useState(() => {
    try {
      const saved = window.localStorage.getItem('examflow_print_card_header');
      return saved || 'Kartu Peserta Ujian Semester';
    } catch {
      return 'Kartu Peserta Ujian Semester';
    }
  });

  useEffect(() => {
    try {
      if (printCardHeader.trim()) {
        window.localStorage.setItem('examflow_print_card_header', printCardHeader);
      } else {
        window.localStorage.removeItem('examflow_print_card_header');
      }
    } catch {
      // Ignore storage access errors
    }
  }, [printCardHeader]);

  // Admin Bulk PIN Generation modal state
  const [showBulkPinModal, setShowBulkPinModal] = useState(false);
  const [bulkPinRunning, setBulkPinRunning] = useState(false);
  const [bulkPinResult, setBulkPinResult] = useState<{
    updatedCount: number;
    className: string | null;
    generatedPins: Array<{ id: number; nis: string; name: string; className: string; pin: string }>;
  } | null>(null);
  const [copiedBulkPins, setCopiedBulkPins] = useState(false);

  const hasAssignedClasses = isAdmin || classes.length > 0;

  useEffect(() => {
    if (classes.length > 0 && !classes.some((c) => c.id === classId)) {
      setClassId(classes[0].id);
    }
    if (selectedClassId !== 'ALL' && !classes.some((c) => String(c.id) === selectedClassId)) {
      setSelectedClassId('ALL');
    }
  }, [classes]);

  useEffect(() => {
    loadStudents();
  }, [selectedClassId]);

  const anyModalOpen =
    showStudentModal ||
    Boolean(pendingPinAction) ||
    Boolean(pinTargetStudent) ||
    Boolean(revealedPin) ||
    Boolean(editTargetStudent) ||
    Boolean(deleteTargetStudent) ||
    showPrintModal ||
    showBulkPinModal;
  const modalBusy =
    importing || saving || updatingPin || savingEdit || deletingStudentId !== null || bulkPinRunning;

  function closeTopModal() {
    if (modalBusy) return;
    if (pendingPinAction) {
      setPendingPinAction(null);
      return;
    }
    if (showStudentModal) {
      setShowStudentModal(false);
      return;
    }
    if (pinTargetStudent) {
      setPinTargetStudent(null);
      return;
    }
    if (revealedPin) {
      setRevealedPin(null);
      return;
    }
    if (editTargetStudent) {
      setEditTargetStudent(null);
      return;
    }
    if (deleteTargetStudent) {
      setDeleteTargetStudent(null);
      return;
    }
    if (showBulkPinModal) {
      setShowBulkPinModal(false);
      return;
    }
    if (showPrintModal) {
      setShowPrintModal(false);
    }
  }

  useBackOverlay(anyModalOpen, closeTopModal, !modalBusy);

  useEffect(() => {
    if (!anyModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTopModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    anyModalOpen,
    showStudentModal,
    pendingPinAction,
    pinTargetStudent,
    revealedPin,
    editTargetStudent,
    deleteTargetStudent,
    showPrintModal,
    showBulkPinModal,
    modalBusy,
  ]);

  async function loadStudents() {
    setLoading(true);
    try {
      const res = await teacherApi.getStudents(
        token,
        selectedClassId === 'ALL' ? undefined : Number(selectedClassId)
      );
      setStudents(res.students);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat data siswa.');
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  }

  function openPinModal(student: StudentRecord) {
    if (!isAdmin) return;
    setPinTargetStudent(student);
    setPinInput('');
    setPendingPinAction(null);
    setPinModalError(null);
  }

  function handleSaveAdminPin(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || !pinTargetStudent || updatingPin) return;
    const trimmed = pinInput.trim();
    if (trimmed && !/^\d{4,6}$/.test(trimmed)) {
      setPinModalError('PIN Semester harus terdiri dari 4–6 digit angka.');
      return;
    }
    setPinModalError(null);
    setPendingPinAction({ mode: 'manual', pin: trimmed || undefined });
  }

  async function handleConfirmPinAction() {
    if (!isAdmin || !pinTargetStudent || !pendingPinAction || updatingPin) return;
    const customPinToSave = pendingPinAction.mode === 'manual' ? pendingPinAction.pin : undefined;
    const wasQuickRandom = pendingPinAction.mode === 'quick-random' || !customPinToSave;
    setUpdatingPin(true);
    setPinModalError(null);
    try {
      const res = await teacherApi.resetStudentPin(token, pinTargetStudent.id, customPinToSave);
      setPendingPinAction(null);
      setPinTargetStudent(null);
      toast.success(
        wasQuickRandom
          ? `PIN Semester baru untuk ${res.name} berhasil di-generate.`
          : `PIN Semester untuk ${res.name} berhasil diperbarui.`
      );
      setRevealedPin({
        nis: res.nis,
        name: res.name,
        pin: res.newPin,
        title: wasQuickRandom ? 'PIN Semester Baru Berhasil Di-generate' : 'PIN Semester Diperbarui',
      });
      await loadStudents();
    } catch (err) {
      setPendingPinAction(null);
      setPinModalError(err instanceof Error ? err.message : 'Gagal memperbarui PIN semester.');
    } finally {
      setUpdatingPin(false);
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await teacherApi.createStudent(token, {
        nis,
        name,
        classId,
        ...(isAdmin && customPin.trim() ? { customPin: customPin.trim() } : {}),
      });
      setShowStudentModal(false);
      setNis('');
      setName('');
      setCustomPin('');
      toast.success(`Siswa "${res.student.name}" berhasil ditambahkan.`);
      setRevealedPin({
        nis: res.student.nis,
        name: res.student.name,
        pin: res.generatedPin,
        title: 'Siswa Ditambahkan & PIN Awal Aktif',
      });
      await loadStudents();
      if (onClassesChanged) {
        await onClassesChanged();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menambahkan siswa.');
    } finally {
      setSaving(false);
    }
  }

  function handleCopyRowPin(student: StudentRecord) {
    if (!student.semester_pin) return;
    navigator.clipboard?.writeText(`NIS: ${student.nis}\nPIN Semester: ${student.semester_pin}`);
    setCopiedRowId(student.id);
    setTimeout(() => setCopiedRowId(null), 1600);
  }

  function openEditStudentModal(student: StudentRecord) {
    setEditTargetStudent(student);
    setEditNis(student.nis);
    setEditName(student.name);
    setEditClassId(student.class_id);
    setEditModalError(null);
  }

  async function handleSaveEditStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!editTargetStudent || savingEdit) return;
    setEditModalError(null);
    setSavingEdit(true);
    try {
      await teacherApi.updateStudent(token, editTargetStudent.id, {
        nis: editNis.trim(),
        name: editName.trim(),
        classId: editClassId,
      });
      setEditTargetStudent(null);
      toast.success(`Data siswa "${editName.trim()}" berhasil diperbarui.`);
      await loadStudents();
      if (onClassesChanged) {
        await onClassesChanged();
      }
    } catch (err) {
      setEditModalError(err instanceof Error ? err.message : 'Gagal memperbarui data siswa.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDeleteStudent(studentId: number) {
    if (deletingStudentId !== null) return;
    setDeletingStudentId(studentId);
    try {
      await teacherApi.deleteStudent(token, studentId);
      setDeleteTargetStudent(null);
      toast.success('Data siswa berhasil dihapus.');
      await loadStudents();
      if (onClassesChanged) {
        await onClassesChanged();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus data siswa.');
    } finally {
      setDeletingStudentId(null);
    }
  }

  function openBulkPinModal() {
    if (!isAdmin) return;
    setBulkPinResult(null);
    setCopiedBulkPins(false);
    setShowBulkPinModal(true);
  }

  async function handleRunBulkPin() {
    if (!isAdmin || bulkPinRunning) return;
    setBulkPinRunning(true);
    try {
      const targetClassId = selectedClassId === 'ALL' ? undefined : Number(selectedClassId);
      const res = await teacherApi.bulkResetStudentPins(token, targetClassId);
      setBulkPinResult(res);
      toast.success(
        `${res.updatedCount} PIN Semester siswa (${res.className ? `Kelas ${res.className}` : 'Semua Kelas'}) berhasil di-generate.`
      );
      await loadStudents();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal melakukan generate PIN massal.');
    } finally {
      setBulkPinRunning(false);
    }
  }

  function handleCopyBulkPins() {
    if (!bulkPinResult || bulkPinResult.generatedPins.length === 0) return;
    const text = bulkPinResult.generatedPins
      .map((p) => `${p.nis}\t${p.name}\tKelas ${p.className}\tPIN: ${p.pin}`)
      .join('\n');
    navigator.clipboard?.writeText(text);
    setCopiedBulkPins(true);
    setTimeout(() => setCopiedBulkPins(false), 2000);
  }

  function handleDownloadBulkPinsCsv() {
    if (!bulkPinResult || bulkPinResult.generatedPins.length === 0) return;
    const escapeCell = (val: string) =>
      val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
    const rows = [
      'NIS,Nama Lengkap,Kelas,PIN Semester Baru',
      ...bulkPinResult.generatedPins.map((p) =>
        [escapeCell(p.nis), escapeCell(p.name), escapeCell(p.className), escapeCell(p.pin)].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = bulkPinResult.className
      ? `pin-baru-kelas-${bulkPinResult.className}.csv`
      : 'pin-baru-semua-kelas.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleTriggerPrintCards() {
    document.body.classList.add('printing-cards');
    const cleanup = () => {
      document.body.classList.remove('printing-cards');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    requestAnimationFrame(() => {
      window.print();
    });
  }

  function openStudentModal(mode: 'single' | 'import' = 'single') {
    setImportError(null);
    setImportResult(null);
    setImportFileName(null);
    setImportModalTab('input');
    setStudentModalMode(mode);
    setShowStudentModal(true);
  }

  function handleLoadSample() {
    setImportText(isAdmin ? ADMIN_SAMPLE_ROWS : buildTeacherSampleRows(classes));
    setImportFileName(null);
    setImportError(null);
    setImportResult(null);
  }

  function handleDownloadTemplate() {
    const content = isAdmin ? ADMIN_TEMPLATE_CSV : buildTeacherTemplateCsv(classes);
    const blob = new Blob(['\uFEFF' + content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = isAdmin ? 'template-import-siswa.csv' : 'template-import-siswa-guru.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleCsvFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportError(null);
    setImportResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setImportText(content);
    };
    reader.onerror = () => {
      setImportError('Gagal membaca file CSV dari perangkat.');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  async function handleSubmitImport(e: React.FormEvent) {
    e.preventDefault();
    if (importing) return;
    if (!importText.trim()) {
      setImportError('Silakan tempel data siswa, klik Muat Contoh, atau pilih file .CSV terlebih dahulu.');
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const res = await teacherApi.importStudents(token, {
        rawText: importText,
        updateExisting,
      });
      setImportResult(res);
      setImportModalTab('result');
      toast.success(
        `Impor siswa selesai: ${res.summary.createdCount} baru, ${res.summary.updatedCount} diperbarui.`
      );
      await loadStudents();
      if (onClassesChanged) {
        await onClassesChanged();
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor data siswa.');
    } finally {
      setImporting(false);
    }
  }

  function handleCopyImportedPins() {
    if (!importResult || importResult.importedPins.length === 0) return;
    const text = importResult.importedPins
      .map((p) => `${p.nis}\t${p.name}\tKelas ${p.className}\tPIN: ${p.pin}`)
      .join('\n');
    navigator.clipboard?.writeText(text);
    setCopiedBatchPins(true);
    setTimeout(() => setCopiedBatchPins(false), 2000);
  }

  function handleDownloadImportedPinsCsv() {
    if (!importResult || importResult.importedPins.length === 0) return;
    const escapeCell = (val: string) =>
      val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
    const rows = [
      'NIS,Nama Lengkap,Kelas,PIN Semester,Status Impor',
      ...importResult.importedPins.map((p) =>
        [
          escapeCell(p.nis),
          escapeCell(p.name),
          escapeCell(p.className),
          escapeCell(p.pin),
          escapeCell(p.action === 'UPDATED' ? 'Diperbarui' : 'Baru'),
        ].join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hasil-import-pin-siswa.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const parsedPreviewCount = importText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0).length;

  const filteredStudents = students.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return s.nis.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
  });

  const selectedClassObj =
    selectedClassId === 'ALL' ? null : classes.find((c) => String(c.id) === selectedClassId) || null;
  const bulkTargetLabel = selectedClassObj ? `Kelas ${selectedClassObj.name}` : 'Semua Kelas';

  const studentCardPages: StudentRecord[][] = [];
  for (let i = 0; i < filteredStudents.length; i += 10) {
    studentCardPages.push(filteredStudents.slice(i, i + 10));
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900">Manajemen Siswa & PIN Semester</h2>
          <p className="text-xs text-slate-500 mt-1">
            {isAdmin
              ? 'Mode Admin Semester: Anda dapat melihat, menetapkan, dan mereset PIN Semester yang berlaku universal lintas seluruh mapel & paket ujian.'
              : 'Mode Guru: Anda dapat melihat PIN Semester aktif serta menambah/mengimpor siswa (NIS, Nama, Kelas). Pengubahan atau reset PIN hanya dapat dilakukan oleh Admin Semester.'}
          </p>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 xl:gap-2 pt-3 border-t border-slate-100">
          <div className="w-full xl:w-auto xl:flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative w-full sm:flex-1 sm:min-w-[140px] sm:max-w-[220px] xl:max-w-[188px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari NIS atau nama..."
                className="w-full pl-8 pr-6 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label="Hapus pencarian siswa"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter Kelas Siswa"
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="w-full sm:w-36 xl:w-32 shrink-0 px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 truncate"
            >
              <option value="ALL">{isAdmin ? 'Semua Kelas' : 'Semua Kelas Saya'}</option>
              {classes.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  Kelas {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-1.5 w-full xl:w-auto xl:shrink-0">
            <button
              type="button"
              onClick={() => setShowPins((prev) => !prev)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 text-center leading-tight sm:whitespace-nowrap cursor-pointer"
              title={showPins ? 'Tutup PIN di layar' : 'Lihat PIN di layar'}
            >
              {showPins ? <EyeOff className="w-3.5 h-3.5 text-slate-600 shrink-0" /> : <Eye className="w-3.5 h-3.5 text-blue-700 shrink-0" />}
              <span>{showPins ? 'Tutup PIN' : 'Lihat PIN'}</span>
            </button>

            <button
              type="button"
              disabled={filteredStudents.length === 0}
              onClick={() => setShowPrintModal(true)}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 text-center leading-tight sm:whitespace-nowrap cursor-pointer"
              title="Cetak Kartu Peserta Ujian sesuai filter saat ini"
            >
              <Printer className="w-3.5 h-3.5 text-slate-700 shrink-0" aria-hidden="true" />
              <span>Cetak Kartu</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                disabled={students.length === 0 || bulkPinRunning}
                onClick={openBulkPinModal}
                title={`Generate PIN Semester baru secara massal untuk ${bulkTargetLabel}`}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2 sm:px-2.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 disabled:opacity-50 text-center leading-tight sm:whitespace-nowrap cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Generate PIN Massal</span>
              </button>
            )}

            <button
              type="button"
              disabled={!hasAssignedClasses}
              onClick={() => openStudentModal('single')}
              title={!hasAssignedClasses ? 'Hubungi Admin Sekolah untuk menetapkan kelas mengajar Anda' : 'Tambah satu siswa atau impor massal'}
              className={`${
                !isAdmin ? 'col-span-2 sm:col-span-1' : ''
              } inline-flex items-center justify-center min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 text-center leading-tight sm:whitespace-nowrap cursor-pointer`}
            >
              Tambah/Import Siswa
            </button>
          </div>
        </div>
      </div>

      <div
        className={`bg-white border border-slate-200 rounded-xl overflow-hidden md:min-h-[420px] transition-opacity duration-150 ${
          loading && hasLoaded ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {/* Mobile Card List (< md) */}
        <div className="md:hidden divide-y divide-slate-100">
          {!hasLoaded && loading ? (
            <div className="py-12 px-5 text-center text-xs text-slate-500">
              Memuat data siswa...
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs text-slate-500">
              <Users className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              {!hasAssignedClasses
                ? 'Akun Anda belum memiliki penugasan kelas mengajar dari Admin Sekolah.'
                : 'Tidak ada siswa yang sesuai dengan filter.'}
            </div>
          ) : (
            filteredStudents.map((st, idx) => (
              <div key={st.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 truncate" title={st.name}>
                        {st.name}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] font-medium text-slate-500 tabular-nums mt-0.5">
                      NIS: {st.nis}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded whitespace-nowrap shrink-0">
                    Kelas {st.class_name}
                  </span>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                      PIN Semester
                    </div>
                    {st.semester_pin ? (
                      <div className="inline-flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono text-sm font-bold text-blue-700 tabular-nums tracking-wider">
                          {showPins ? st.semester_pin : '••••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyRowPin(st)}
                          className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
                          title="Salin NIS & PIN Semester"
                          aria-label={`Salin PIN ${st.name}`}
                        >
                          {copiedRowId === st.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <div className="text-[11px] text-emerald-700 font-medium mt-0.5">Terproteksi Hash</div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[10px] text-slate-400">Pembaruan PIN</div>
                    <div className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                      {formatPinUpdatedAt(st.pin_updated_at)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={deletingStudentId === st.id}
                    onClick={() => openEditStudentModal(st)}
                    className="inline-flex items-center justify-center min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                  >
                    Edit
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={deletingStudentId === st.id}
                      onClick={() => openPinModal(st)}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Ubah PIN
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={deletingStudentId === st.id}
                    onClick={() => setDeleteTargetStudent(st)}
                    className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-red-600 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                    aria-label={`Hapus ${st.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Hapus
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Tablet & Desktop Table (md+) */}
        <div className="hidden md:block">
          <div className="flex xl:hidden items-center justify-between px-4 py-2 bg-slate-50/80 border-b border-slate-200 text-[11px] text-slate-500">
            <span>Geser tabel ke samping untuk melihat PIN &amp; tombol aksi</span>
            <span className="font-mono" aria-hidden="true">→</span>
          </div>
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[940px] xl:min-w-0 table-fixed text-left border-collapse">
              <colgroup>
                <col className="w-[50px]" />
                <col className="w-[96px]" />
                <col />
                <col className="w-[82px]" />
                <col className="w-[132px]" />
                <col className="w-[168px]" />
                <col className="w-[180px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pl-4 pr-2 text-center whitespace-nowrap">No</th>
                  <th className="py-3 px-3 whitespace-nowrap">NIS</th>
                  <th className="py-3 px-3 whitespace-nowrap">Nama Siswa</th>
                  <th className="py-3 px-2.5 whitespace-nowrap">Kelas</th>
                  <th className="py-3 px-3 whitespace-nowrap">PIN Semester</th>
                  <th className="py-3 px-3 whitespace-nowrap">Pembaruan PIN</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {!hasLoaded && loading ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-5 text-center text-slate-500">
                      Memuat data siswa...
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-5 text-center text-slate-500">
                      <Users className="w-6 h-6 text-slate-400 mx-auto mb-2" />
                      {!hasAssignedClasses
                        ? 'Akun Anda belum memiliki penugasan kelas mengajar dari Admin Sekolah.'
                        : 'Tidak ada siswa yang sesuai dengan filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((st, idx) => (
                    <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 pl-4 pr-2 text-center font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {st.nis}
                      </td>
                      <td className="py-3 px-3 font-medium text-slate-900 truncate" title={st.name}>
                        {st.name}
                      </td>
                      <td className="py-3 px-2.5 text-slate-700 whitespace-nowrap">Kelas {st.class_name}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {st.semester_pin ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-700 tabular-nums tracking-wider">
                              {showPins ? st.semester_pin : '••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyRowPin(st)}
                              className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
                              title="Salin NIS & PIN Semester"
                              aria-label={`Salin PIN ${st.name}`}
                            >
                              {copiedRowId === st.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-emerald-700 font-medium">Terproteksi Hash</span>
                        )}
                      </td>
                      <td
                        className="py-3 px-3 text-[11px] text-slate-500 font-mono tabular-nums whitespace-nowrap"
                        title={st.pin_updated_at}
                      >
                        {formatPinUpdatedAt(st.pin_updated_at)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={deletingStudentId === st.id}
                            onClick={() => openEditStudentModal(st)}
                            className="inline-flex items-center px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                            title="Edit NIS, Nama, atau Kelas"
                          >
                            Edit
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              disabled={deletingStudentId === st.id}
                              onClick={() => openPinModal(st)}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                              title="Ubah / Reset PIN Semester"
                            >
                              <KeyRound className="w-3 h-3 shrink-0" aria-hidden="true" />
                              PIN
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={deletingStudentId === st.id}
                            onClick={() => setDeleteTargetStudent(st)}
                            className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                            title="Hapus Siswa"
                            aria-label={`Hapus ${st.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Unified Tambah / Import Siswa Tabbed Modal */}
      {showStudentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tambah atau Import Siswa"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !importing &&
              !saving &&
              !importText.trim() &&
              !nis.trim() &&
              !name.trim() &&
              !customPin.trim()
            ) {
              setShowStudentModal(false);
            }
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            {/* Modal Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  Tambah / Import Siswa
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {studentModalMode === 'single'
                    ? isAdmin
                      ? 'Tambahkan satu siswa baru beserta opsi PIN Semester khusus.'
                      : 'Tambahkan satu siswa baru (PIN awal dibuat otomatis oleh server).'
                    : isAdmin
                      ? 'Tambahkan atau perbarui daftar siswa secara massal dari Excel, CSV, atau teks terstruktur.'
                      : 'Tambahkan daftar siswa (NIS, Nama, Kelas) secara massal; PIN awal dibuat otomatis oleh server.'}
                </p>
              </div>
              <button
                type="button"
                disabled={importing || saving}
                onClick={() => setShowStudentModal(false)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 shrink-0 cursor-pointer"
                aria-label="Tutup modal tambah atau import siswa"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Segmented Tab Bar */}
            <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar shrink-0">
              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-hidden">
                <button
                  type="button"
                  disabled={importing || saving}
                  onClick={() => setStudentModalMode('single')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    studentModalMode === 'single'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tambah Satu Siswa
                </button>
                <button
                  type="button"
                  disabled={importing || saving}
                  onClick={() => setStudentModalMode('import')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    studentModalMode === 'import'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Import Massal (CSV / Excel)
                </button>
              </div>

              {studentModalMode === 'import' && (
                <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-lg overflow-x-hidden">
                  <button
                    type="button"
                    onClick={() => setImportModalTab('input')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      importModalTab === 'input'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Input Data (<span className="tabular-nums">{parsedPreviewCount}</span>)
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportModalTab('result')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      importModalTab === 'result'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hasil Impor &amp; PIN
                    {importResult ? ` (${importResult.importedPins.length})` : ''}
                  </button>
                </div>
              )}
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overflow-x-hidden scrollbar-stable">
              {studentModalMode === 'single' ? (
                <form id="add-single-student-form" onSubmit={handleAddStudent} className="space-y-4 max-w-lg mx-auto">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">NIS</label>
                    <input
                      type="text"
                      required
                      value={nis}
                      onChange={(e) => setNis(e.target.value)}
                      placeholder="Contoh: 20260807"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap Siswa</label>
                    <input
                      type="text"
                      required
                      autoCapitalize="characters"
                      value={name}
                      onChange={(e) => handleUppercaseChange(e, setName)}
                      placeholder="Contoh: RAKA PRATAMA"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                    <select
                      value={classId}
                      onChange={(e) => setClassId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          Kelas {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isAdmin ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        PIN Semester 4–6 Digit (Opsional — kosongkan untuk otomatis)
                      </label>
                      <input
                        type="text"
                        pattern="\d{4,6}"
                        maxLength={6}
                        value={customPin}
                        onChange={(e) => setCustomPin(e.target.value.replace(/\D/g, ''))}
                        placeholder="Otomatis 6 digit acak"
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600 leading-relaxed">
                      PIN Semester awal akan dibuat otomatis oleh server (terproteksi hash <span className="font-mono">scrypt</span>) dan berlaku untuk seluruh mata pelajaran serta paket ujian di semester ini.
                    </div>
                  )}
                </form>
              ) : importModalTab === 'input' ? (
                <div className="space-y-4">
                  {/* Toolbar Atas */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleLoadSample}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                        Muat Contoh
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                        Template CSV
                      </button>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        Pilih File .CSV
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.txt,text/csv"
                        onChange={handleCsvFileSelected}
                        className="hidden"
                      />
                    </div>

                    {importFileName && (
                      <span className="text-xs font-mono text-slate-600 truncate max-w-xs">
                        File: {importFileName}
                      </span>
                    )}
                  </div>

                  {/* Petunjuk Format */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs text-slate-700">
                    <div className="flex items-center gap-2 font-semibold text-slate-900">
                      <Info className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                      {isAdmin
                        ? 'Aturan Urutan Kolom (Salin-Tempel Excel / CSV)'
                        : 'Aturan Urutan 3 Kolom Wajib (Salin-Tempel Excel / CSV)'}
                    </div>
                    {isAdmin ? (
                      <p className="leading-relaxed text-slate-600">
                        Susun setiap baris dengan urutan:{' '}
                        <strong className="text-slate-900">1. NIS / No. Ujian</strong>,{' '}
                        <strong className="text-slate-900">2. Nama Lengkap</strong>,{' '}
                        <strong className="text-slate-900">3. Kelas</strong> (misal: <span className="font-mono">7A</span>, <span className="font-mono">8A</span>), dan{' '}
                        <strong className="text-slate-900">4. PIN Semester</strong> (opsional 4–6 digit; jika kosong, server menetapkan PIN awal otomatis dan menyimpan hash <span className="font-mono">scrypt</span>).
                      </p>
                    ) : (
                      <p className="leading-relaxed text-slate-600">
                        Susun setiap baris dengan urutan:{' '}
                        <strong className="text-slate-900">1. NIS / No. Ujian</strong>,{' '}
                        <strong className="text-slate-900">2. Nama Lengkap</strong>, dan{' '}
                        <strong className="text-slate-900">3. Kelas</strong> (misal: <span className="font-mono">7A</span>, <span className="font-mono">8A</span>, <span className="font-mono">8B</span>). PIN Semester awal untuk siswa baru dibuat otomatis oleh server dan disimpan dengan hash <span className="font-mono">scrypt</span>.
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500">
                      Parser mendukung salin-tempel langsung dari tabel Excel (pemisah <span className="font-mono">Tab</span>), koma (<span className="font-mono">,</span>), atau titik koma (<span className="font-mono">;</span>). Baris kosong dan baris header otomatis diabaikan.
                    </p>
                  </div>

                  {importError && (
                    <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{importError}</span>
                    </div>
                  )}

                  {/* Area Teks Paste / Pratinjau CSV */}
                  <form id="import-students-form" onSubmit={handleSubmitImport} className="space-y-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="students-import-textarea" className="text-xs font-semibold text-slate-700">
                          Data Siswa (Tempel dari Excel / CSV)
                        </label>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {parsedPreviewCount} baris terdeteksi
                        </span>
                      </div>
                      <textarea
                        id="students-import-textarea"
                        rows={7}
                        value={importText}
                        onChange={(e) => setImportText(e.target.value)}
                        placeholder={
                          isAdmin
                            ? `20260106,Budi Santoso,7A\n20260107,Citra Dewi Lestari,7B,458210`
                            : `20260106,Budi Santoso,7A\n20260107,Citra Dewi Lestari,7B`
                        }
                        className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 text-xs font-medium text-slate-800 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={updateExisting}
                        onChange={(e) => setUpdateExisting(e.target.checked)}
                        className="rounded border-slate-300 text-blue-700"
                      />
                      {isAdmin
                        ? 'Perbarui nama & kelas (serta PIN jika kolom ke-4 diisi) bila NIS sudah ada'
                        : 'Perbarui nama dan kelas jika NIS sudah ada di Daftar Siswa (PIN Semester tidak diubah)'}
                    </label>
                  </form>
                </div>
              ) : (
                <div className="space-y-4">
                  {!importResult ? (
                    <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl">
                      <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-slate-800">Belum ada hasil impor</p>
                      <p className="text-xs text-slate-500 mt-1 mb-4">
                        Isi atau tempel data siswa pada tab Input Data, lalu klik Simpan / Import Data Siswa.
                      </p>
                      <button
                        type="button"
                        onClick={() => setImportModalTab('input')}
                        className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 whitespace-nowrap cursor-pointer"
                      >
                        Kembali ke Input Data
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                        Ringkasan Hasil Impor
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                          <div className="text-[11px] text-emerald-800">Ditambahkan</div>
                          <div className="font-mono text-xl font-bold text-emerald-900 tabular-nums mt-0.5">
                            {importResult.summary.createdCount}
                          </div>
                        </div>
                        <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                          <div className="text-[11px] text-blue-800">Diperbarui</div>
                          <div className="font-mono text-xl font-bold text-blue-900 tabular-nums mt-0.5">
                            {importResult.summary.updatedCount}
                          </div>
                        </div>
                        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                          <div className="text-[11px] text-amber-800">Dilewati (Duplikat)</div>
                          <div className="font-mono text-xl font-bold text-amber-900 tabular-nums mt-0.5">
                            {importResult.summary.skippedCount}
                          </div>
                        </div>
                        <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                          <div className="text-[11px] text-red-800">Baris Gagal</div>
                          <div className="font-mono text-xl font-bold text-red-900 tabular-nums mt-0.5">
                            {importResult.summary.errorCount}
                          </div>
                        </div>
                      </div>

                      {importResult.importedPins.length > 0 && (
                        <div className="border border-slate-200 rounded-xl overflow-hidden">
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-xs font-bold text-slate-900">
                                Daftar Siswa & PIN Semester (<span className="tabular-nums">{importResult.importedPins.length}</span> siswa)
                              </div>
                              <div className="text-[11px] text-slate-500">
                                PIN tersimpan dengan hash scrypt dan berlaku universal lintas seluruh mapel & paket ujian.
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={handleCopyImportedPins}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {copiedBatchPins ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                {copiedBatchPins ? 'Tersalin' : 'Salin Semua'}
                              </button>
                              <button
                                type="button"
                                onClick={handleDownloadImportedPinsCsv}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Unduh CSV PIN
                              </button>
                            </div>
                          </div>

                          <div className="max-h-52 overflow-auto scrollbar-stable">
                            <table className="w-full min-w-[520px] sm:min-w-0 text-left border-collapse text-xs">
                              <thead>
                                <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
                                  <th className="py-2 px-4">NIS</th>
                                  <th className="py-2 px-4">Nama Lengkap</th>
                                  <th className="py-2 px-4">Kelas</th>
                                  <th className="py-2 px-4">PIN Semester</th>
                                  <th className="py-2 px-4 text-right">Status</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {importResult.importedPins.map((p) => (
                                  <tr key={`${p.nis}-${p.action}`}>
                                    <td className="py-2 px-4 font-mono font-semibold text-slate-900 tabular-nums">{p.nis}</td>
                                    <td className="py-2 px-4 text-slate-800">{p.name}</td>
                                    <td className="py-2 px-4 text-slate-600">Kelas {p.className}</td>
                                    <td className="py-2 px-4 font-mono font-bold text-blue-700 tabular-nums">{p.pin}</td>
                                    <td className="py-2 px-4 text-right text-[11px] font-semibold text-slate-600">
                                      {p.action === 'UPDATED' ? 'Diperbarui' : 'Baru'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}

                      {importResult.skipped.length > 0 && (
                        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                          <div className="font-semibold">Baris Duplikat Dilewati:</div>
                          {importResult.skipped.map((s) => (
                            <div key={`${s.lineNumber}-${s.nis}`} className="font-mono text-[11px]">
                              Baris {s.lineNumber} ({s.nis} · {s.name}): {s.reason}
                            </div>
                          ))}
                        </div>
                      )}

                      {importResult.errors.length > 0 && (
                        <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1">
                          <div className="font-semibold">Baris Gagal Diproses:</div>
                          {importResult.errors.map((errItem) => (
                            <div key={errItem.lineNumber} className="font-mono text-[11px]">
                              Baris {errItem.lineNumber} (&ldquo;{errItem.raw}&rdquo;): {errItem.reason}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Pinned Modal Footer Action Buttons */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
              <span className="text-[11px] text-slate-500">
                {studentModalMode === 'single'
                  ? 'PIN Semester berlaku lintas mapel & paket ujian.'
                  : importModalTab === 'result' && importResult
                    ? 'Semua PIN siswa tersimpan aman dengan hash scrypt di server.'
                    : isAdmin
                      ? 'Format: NIS, Nama, Kelas, PIN (opsional)'
                      : 'Format wajib: NIS, Nama, Kelas (PIN awal otomatis)'}
              </span>
              <div className="flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  disabled={importing || saving}
                  onClick={() => setShowStudentModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {studentModalMode === 'import' && importResult ? 'Tutup' : 'Batal'}
                </button>
                {studentModalMode === 'single' ? (
                  <button
                    type="submit"
                    form="add-single-student-form"
                    disabled={saving}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {saving ? 'Menyimpan...' : 'Simpan Siswa'}
                  </button>
                ) : (
                  <button
                    type="submit"
                    form="import-students-form"
                    disabled={importing || !importText.trim() || importModalTab !== 'input'}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {importing ? 'Mengimpor...' : 'Simpan / Import Data Siswa'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Edit / Reset Semester PIN Modal */}
      {isAdmin && pinTargetStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ubah atau Reset PIN Semester"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !updatingPin && !pendingPinAction && !pinInput.trim()) {
              setPinTargetStudent(null);
            }
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Ubah / Reset PIN Semester</h3>
              <button
                type="button"
                disabled={updatingPin}
                onClick={() => setPinTargetStudent(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              PIN Semester bersifat universal untuk semua mata pelajaran dan paket ujian siswa ini sepanjang semester berjalan.
            </p>

            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg mb-4 text-xs space-y-1">
              <div className="font-semibold text-slate-900">{pinTargetStudent.name}</div>
              <div className="text-slate-600 font-mono tabular-nums">
                NIS: {pinTargetStudent.nis} · Kelas {pinTargetStudent.class_name}
              </div>
              <div className="text-slate-600">
                PIN Aktif Saat Ini:{' '}
                <strong className="font-mono text-blue-700 tabular-nums">
                  {pinTargetStudent.semester_pin || 'Terproteksi Hash'}
                </strong>
              </div>
            </div>

            {pinModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {pinModalError}
              </div>
            )}

            <form onSubmit={handleSaveAdminPin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  PIN Semester Baru (4–6 digit angka)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="Kosongkan untuk acak otomatis"
                    className="flex-1 px-3.5 py-2 text-sm font-mono font-bold tracking-widest border border-slate-300 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setPinInput(generateRandomSixDigits())}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg shrink-0 cursor-pointer"
                    title="Isi PIN acak 6 digit"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Acak
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={updatingPin}
                  onClick={() => {
                    setPinModalError(null);
                    setPendingPinAction({ mode: 'quick-random' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Reset Acak Otomatis
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={updatingPin}
                    onClick={() => setPinTargetStudent(null)}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={updatingPin}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {updatingPin ? 'Menyimpan...' : 'Simpan PIN Baru'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Generate / Update Student Semester PIN Modal */}
      <ConfirmModal
        open={Boolean(isAdmin && pinTargetStudent && pendingPinAction)}
        zIndexClass="z-[60]"
        tone={pendingPinAction?.mode === 'manual' && pendingPinAction.pin ? 'primary' : 'warning'}
        icon={<KeyRound className="w-4 h-4 text-amber-700" aria-hidden="true" />}
        title={
          pendingPinAction?.mode === 'manual' && pendingPinAction.pin
            ? 'Konfirmasi Simpan PIN Baru?'
            : 'Konfirmasi Generate PIN Baru?'
        }
        description={
          pendingPinAction?.mode === 'manual' && pendingPinAction.pin
            ? 'PIN lama siswa akan langsung diganti dengan PIN baru di bawah ini dan langsung berlaku untuk masuk ujian berikutnya.'
            : 'Sistem akan membuat PIN 6 digit acak baru untuk siswa ini. PIN semester sebelumnya otomatis hangus dan tidak lagi berlaku.'
        }
        details={
          pinTargetStudent && (
            <>
              <div className="font-semibold text-slate-900">{pinTargetStudent.name}</div>
              <div className="text-slate-600 font-mono tabular-nums">
                NIS: {pinTargetStudent.nis} · Kelas {pinTargetStudent.class_name}
              </div>
              {pendingPinAction?.mode === 'manual' && pendingPinAction.pin ? (
                <div className="text-slate-600">
                  PIN Baru:{' '}
                  <strong className="font-mono text-blue-700 tracking-widest tabular-nums">
                    {pendingPinAction.pin}
                  </strong>
                </div>
              ) : (
                <div className="text-slate-600">
                  PIN Saat Ini:{' '}
                  <strong className="font-mono text-slate-800 tabular-nums">
                    {pinTargetStudent.semester_pin || 'Terproteksi Hash'}
                  </strong>
                </div>
              )}
            </>
          )
        }
        confirmLabel={
          pendingPinAction?.mode === 'manual' && pendingPinAction.pin
            ? 'Ya, Simpan PIN Baru'
            : 'Ya, Generate PIN Baru'
        }
        busyLabel="Memproses PIN..."
        busy={updatingPin}
        onConfirm={handleConfirmPinAction}
        onCancel={() => setPendingPinAction(null)}
      />

      {/* Revealed PIN Confirmation Modal */}
      {revealedPin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={revealedPin.title}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRevealedPin(null);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-4 sm:p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="font-display text-base font-bold text-slate-900">{revealedPin.title}</h3>
            <p className="text-xs text-slate-500 mt-1">
              PIN Semester ini tersimpan dengan hash scrypt dan berlaku universal untuk seluruh ujian siswa pada semester berjalan.
            </p>

            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl text-center">
              <div className="text-xs font-semibold text-slate-800">{revealedPin.name}</div>
              <div className="text-xs text-slate-500 font-mono mt-0.5">NIS: {revealedPin.nis}</div>
              <div className="mt-3 font-mono text-3xl font-bold tracking-[0.25em] text-blue-700 tabular-nums">
                {revealedPin.pin}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(`NIS: ${revealedPin.nis}\nPIN Semester: ${revealedPin.pin}`);
                  setCopiedPin(true);
                  setTimeout(() => setCopiedPin(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {copiedPin ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Salin Kredensial
              </button>
              <button
                type="button"
                onClick={() => setRevealedPin(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student Modal */}
      {editTargetStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Edit Data Siswa"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            const isDirty =
              editNis.trim() !== editTargetStudent.nis ||
              editName.trim() !== editTargetStudent.name ||
              editClassId !== editTargetStudent.class_id;
            if (e.target === e.currentTarget && !savingEdit && !isDirty) {
              setEditTargetStudent(null);
            }
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">Edit Data Siswa</h3>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditTargetStudent(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {editModalError}
              </div>
            )}

            <form onSubmit={handleSaveEditStudent} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIS</label>
                <input
                  type="text"
                  required
                  value={editNis}
                  onChange={(e) => setEditNis(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap Siswa</label>
                <input
                  type="text"
                  required
                  autoCapitalize="characters"
                  value={editName}
                  onChange={(e) => handleUppercaseChange(e, setEditName)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kelas</label>
                <select
                  value={editClassId}
                  onChange={(e) => setEditClassId(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      Kelas {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTargetStudent(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {savingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Student Confirmation Modal */}
      {deleteTargetStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Siswa"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && deletingStudentId === null) {
              setDeleteTargetStudent(null);
            }
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
                  <Trash2 className="w-4 h-4 text-red-600" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">Hapus Data Siswa?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Tindakan ini akan menghapus akun siswa beserta seluruh riwayat sesi dan jawaban ujiannya secara permanen.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingStudentId !== null}
                onClick={() => setDeleteTargetStudent(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Tutup konfirmasi hapus"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-semibold text-slate-900">{deleteTargetStudent.name}</div>
              <div className="text-slate-600 font-mono">
                NIS: {deleteTargetStudent.nis} · Kelas {deleteTargetStudent.class_name}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={deletingStudentId !== null}
                onClick={() => setDeleteTargetStudent(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingStudentId !== null}
                onClick={() => handleDeleteStudent(deleteTargetStudent.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {deletingStudentId === deleteTargetStudent.id ? 'Menghapus...' : 'Ya, Hapus Siswa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Bulk PIN Generation Modal */}
      {isAdmin && showBulkPinModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Generate PIN Semester Massal"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !bulkPinRunning) setShowBulkPinModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4 text-amber-700" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">Generate PIN Semester Massal</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Target aktif berdasarkan filter kelas: <strong className="text-slate-800">{bulkTargetLabel}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={bulkPinRunning}
                onClick={() => setShowBulkPinModal(false)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
                aria-label="Tutup modal generate PIN massal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!bulkPinResult ? (
              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 space-y-1.5">
                  <p className="font-semibold">Konfirmasi Pembaruan PIN Massal</p>
                  <p className="leading-relaxed">
                    Sistem akan membuat PIN 6 digit acak baru untuk <strong>{students.length} siswa</strong> pada{' '}
                    <strong>{bulkTargetLabel}</strong>. Seluruh PIN lama pada kelompok ini otomatis diganti dan tidak lagi berlaku saat masuk ujian.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={bulkPinRunning}
                    onClick={() => setShowBulkPinModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={bulkPinRunning || students.length === 0}
                    onClick={handleRunBulkPin}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${bulkPinRunning ? 'animate-spin' : ''}`} aria-hidden="true" />
                    {bulkPinRunning ? 'Memproses PIN Baru...' : `Ya, Generate ${students.length} PIN Baru`}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="px-4 sm:px-6 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {bulkPinResult.updatedCount} PIN Semester baru berhasil dibuat (
                      {bulkPinResult.className ? `Kelas ${bulkPinResult.className}` : 'Semua Kelas'}).
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCopyBulkPins}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                    >
                      {copiedBulkPins ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedBulkPins ? 'Tersalin' : 'Salin Semua PIN'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadBulkPinsCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Unduh CSV PIN Baru
                    </button>
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-auto scrollbar-stable">
                  <table className="w-full min-w-[480px] sm:min-w-0 text-left border-collapse">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                      <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="px-4 py-2.5">NIS</th>
                        <th className="px-4 py-2.5">Nama Siswa</th>
                        <th className="px-4 py-2.5">Kelas</th>
                        <th className="px-4 py-2.5">PIN Baru</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {bulkPinResult.generatedPins.map((row) => (
                        <tr key={row.id}>
                          <td className="px-4 py-2 font-mono text-slate-700 tabular-nums">{row.nis}</td>
                          <td className="px-4 py-2 font-medium text-slate-900">{row.name}</td>
                          <td className="px-4 py-2 text-slate-600">Kelas {row.className}</td>
                          <td className="px-4 py-2 font-mono font-bold text-blue-700 tracking-wider tabular-nums">
                            {row.pin}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="px-6 py-3.5 border-t border-slate-200 flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowBulkPinModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                  >
                    Selesai &amp; Tutup
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Printable Exam Participant Cards Modal */}
      {showPrintModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cetak Kartu Peserta Ujian"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowPrintModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-start sm:items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                  Cetak Kartu Peserta Ujian ({filteredStudents.length} Siswa · {studentCardPages.length} Halaman)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tata letak otomatis 10 kartu per halaman A4 (2 kolom × 5 baris), sehingga kartu ke-11 dimulai di halaman berikutnya. Gunakan dialog Cetak / Simpan PDF browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                aria-label="Tutup modal cetak kartu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-end justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-end gap-3 flex-1 min-w-0 sm:min-w-[260px]">
                <div className="flex flex-col gap-1 w-full sm:w-64">
                  <label
                    htmlFor="print-card-header-input"
                    className="text-[11px] font-semibold text-slate-600"
                  >
                    Judul Kartu
                  </label>
                  <input
                    id="print-card-header-input"
                    type="text"
                    spellCheck={false}
                    value={printCardHeader}
                    onChange={(e) => setPrintCardHeader(e.target.value)}
                    placeholder="Contoh: Kartu Peserta ASAS Ganjil"
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg w-full focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="flex flex-col gap-1 w-full sm:w-48">
                  <label
                    htmlFor="print-card-class-filter"
                    className="text-[11px] font-semibold text-slate-600"
                  >
                    Filter Kelas
                  </label>
                  <select
                    id="print-card-class-filter"
                    aria-label="Filter Kelas Kartu Peserta"
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="ALL">{isAdmin ? 'Semua Kelas' : 'Semua Kelas Saya'}</option>
                    {classes.map((c) => (
                      <option key={c.id} value={String(c.id)}>
                        Kelas {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                disabled={loading || filteredStudents.length === 0}
                onClick={handleTriggerPrintCards}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer shrink-0"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                Cetak / Simpan PDF
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-stable p-4 sm:p-6 bg-slate-100">
              {loading ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  Memuat daftar kartu peserta...
                </div>
              ) : filteredStudents.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                  Tidak ada siswa yang sesuai dengan filter kelas saat ini.
                </div>
              ) : (
                <div id="printable-student-cards" className="space-y-5">
                  {studentCardPages.map((pageCards, pageIdx) => (
                    <div
                      key={pageIdx}
                      className={`print-card-page bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3.5 ${
                        pageCards.length >= 9 ? 'print-card-page--full' : ''
                      }`}
                    >
                      {pageCards.map((st) => (
                      <div
                        key={st.id}
                        className="print-card-item border border-slate-300 rounded-lg p-3 bg-white flex flex-col gap-2"
                      >
                        <div className="border-b border-slate-200 pb-1.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold uppercase tracking-wider text-blue-700">
                              ExamFlow Pro
                            </div>
                            <div className="text-[11px] font-bold text-slate-900 leading-snug break-words">
                              {printCardHeader.trim() || 'Kartu Peserta Ujian Semester'}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-slate-800 border border-slate-300 px-1.5 py-0.5 rounded shrink-0">
                            Kelas {st.class_name}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-xs">
                          <div className="col-span-2">
                            <div className="text-[9px] text-slate-500">Nama Peserta</div>
                            <div className="font-bold text-slate-900 text-xs leading-snug break-words">{st.name}</div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">NIS / No. Ujian</div>
                            <div className="font-mono font-bold text-slate-900 tabular-nums text-xs">{st.nis}</div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">PIN Semester</div>
                            <div className="font-mono font-bold text-blue-700 tracking-wider tabular-nums text-xs">
                              {st.semester_pin || '—'}
                            </div>
                          </div>
                        </div>

                        <div className="pt-1 border-t border-dashed border-slate-200 text-[9px] text-slate-500 leading-snug">
                          Gunakan NIS &amp; PIN di atas untuk masuk melalui aplikasi Exambro atau Portal Ujian Siswa.
                        </div>
                      </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {typeof document !== 'undefined' &&
            createPortal(
              <div id="printable-cards-portal" className="hidden">
                {studentCardPages.map((pageCards, pageIdx) => (
                  <div
                    key={pageIdx}
                    className={`print-card-page ${
                      pageCards.length >= 9 ? 'print-card-page--full' : ''
                    }`}
                  >
                    {pageCards.map((st) => (
                      <div
                        key={st.id}
                        className="print-card-item border border-slate-300 rounded-lg p-3 bg-white flex flex-col gap-2"
                      >
                        <div className="border-b border-slate-200 pb-1.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[9px] font-bold uppercase tracking-wider text-blue-700">
                              ExamFlow Pro
                            </div>
                            <div className="text-[11px] font-bold text-slate-900 leading-snug break-words">
                              {printCardHeader.trim() || 'Kartu Peserta Ujian Semester'}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-slate-800 border border-slate-300 px-1.5 py-0.5 rounded shrink-0">
                            Kelas {st.class_name}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 text-xs">
                          <div className="col-span-2">
                            <div className="text-[9px] text-slate-500">Nama Peserta</div>
                            <div className="font-bold text-slate-900 text-xs leading-snug break-words">{st.name}</div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">NIS / No. Ujian</div>
                            <div className="font-mono font-bold text-slate-900 tabular-nums text-xs">{st.nis}</div>
                          </div>
                          <div>
                            <div className="text-[9px] text-slate-500">PIN Semester</div>
                            <div className="font-mono font-bold text-blue-700 tracking-wider tabular-nums text-xs">
                              {st.semester_pin || '—'}
                            </div>
                          </div>
                        </div>

                        <div className="pt-1 border-t border-dashed border-slate-200 text-[9px] text-slate-500 leading-snug">
                          Gunakan NIS &amp; PIN di atas untuk masuk melalui aplikasi Exambro atau Portal Ujian Siswa.
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>,
              document.body
            )}
        </div>
      )}
    </div>
  );
};
