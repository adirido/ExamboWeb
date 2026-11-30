import React, { useEffect, useRef, useState } from 'react';
import {
  UserCog,
  Plus,
  Search,
  Trash2,
  X,
  Copy,
  Check,
  Upload,
  Download,
  BookOpen,
  FileSpreadsheet,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Users,
  Link2,
  GraduationCap,
  Eye,
  EyeOff,
} from 'lucide-react';
import { teacherApi } from '../api';
import { useToast } from './ToastProvider';
import { handleUppercaseChange } from '../utils/inputHelpers';
import type {
  ClassItem,
  ImportTeachersResult,
  SubjectItem,
  TeacherAccountRecord,
} from '../types';

interface AdminManagementViewProps {
  token: string;
  currentTeacherId: number;
  subjects: SubjectItem[];
  classes: ClassItem[];
  onContextChanged: () => Promise<void>;
}

const TEACHER_CSV_SAMPLE = [
  'Ahmad Fauzi,198805122015031002,TEACHER,',
  'Dewi Kartika,NIY-202602,TEACHER,guru2026',
  'Rizky Pratama,admin.sekolah,ADMIN,',
].join('\n');

const TEACHER_CSV_TEMPLATE = [
  'Nama Lengkap,NIP / ID Login,Role,Password (Opsional)',
  'Ahmad Fauzi,198805122015031002,TEACHER,',
  'Dewi Kartika,NIY-202602,TEACHER,guru2026',
  'Rizky Pratama,admin.sekolah,ADMIN,',
].join('\n');

export const AdminManagementView: React.FC<AdminManagementViewProps> = ({
  token,
  currentTeacherId,
  subjects: contextSubjects,
  classes,
  onContextChanged,
}) => {
  const toast = useToast();
  const [subTab, setSubTab] = useState<'teachers' | 'subjects' | 'classes'>('teachers');

  // Teachers state
  const [teachers, setTeachers] = useState<TeacherAccountRecord[]>([]);
  const [loadingTeachers, setLoadingTeachers] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'ADMIN' | 'TEACHER'>('ALL');
  const [deleteTargetTeacher, setDeleteTargetTeacher] = useState<TeacherAccountRecord | null>(null);
  const [busyTeacherId, setBusyTeacherId] = useState<number | null>(null);
  const [confirmRemoveAssignId, setConfirmRemoveAssignId] = useState<number | null>(null);
  const [busyAssignId, setBusyAssignId] = useState<number | null>(null);
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Record<number, boolean>>({});

  // Add / Edit Teacher Modal
  const [showTeacherModal, setShowTeacherModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherAccountRecord | null>(null);
  const [formName, setFormName] = useState('');
  const [formNip, setFormNip] = useState('');
  const [formRole, setFormRole] = useState<'TEACHER' | 'ADMIN'>('TEACHER');
  const [formPassword, setFormPassword] = useState('');
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [teacherModalError, setTeacherModalError] = useState<string | null>(null);
  const [savingTeacher, setSavingTeacher] = useState(false);

  // Credential reveal modal (for newly created teacher)
  const [revealedCredential, setRevealedCredential] = useState<{
    name: string;
    nip: string;
    password: string;
    title: string;
  } | null>(null);
  const [copiedCredential, setCopiedCredential] = useState(false);

  // Assign Subject/Class Modal (Multi-select)
  const [assignTarget, setAssignTarget] = useState<TeacherAccountRecord | null>(null);
  const [assignSubjectIds, setAssignSubjectIds] = useState<number[]>([]);
  const [assignClassIds, setAssignClassIds] = useState<number[]>([]);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [savingAssign, setSavingAssign] = useState(false);

  // Import CSV Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importModalTab, setImportModalTab] = useState<'input' | 'result'>('input');
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState<string | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportTeachersResult | null>(null);
  const [copiedBatchCreds, setCopiedBatchCreds] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Subjects state
  const [subjects, setSubjects] = useState<SubjectItem[]>(contextSubjects);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [deleteTargetSubject, setDeleteTargetSubject] = useState<SubjectItem | null>(null);
  const [busySubjectId, setBusySubjectId] = useState<number | null>(null);

  // Add / Edit Subject Modal
  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectItem | null>(null);
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjectModalError, setSubjectModalError] = useState<string | null>(null);
  const [savingSubject, setSavingSubject] = useState(false);

  // Classes state
  const [classesList, setClassesList] = useState<ClassItem[]>(classes);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [deleteTargetClass, setDeleteTargetClass] = useState<ClassItem | null>(null);
  const [busyClassId, setBusyClassId] = useState<number | null>(null);

  // Add / Edit Class Modal
  const [showClassModal, setShowClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassItem | null>(null);
  const [classNameInput, setClassNameInput] = useState('');
  const [classGradeInput, setClassGradeInput] = useState<number>(8);
  const [classModalError, setClassModalError] = useState<string | null>(null);
  const [savingClass, setSavingClass] = useState(false);

  async function loadTeachers() {
    setLoadingTeachers(true);
    try {
      const res = await teacherApi.getAdminTeachers(token);
      setTeachers(res.teachers);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar akun guru.');
    } finally {
      setLoadingTeachers(false);
    }
  }

  async function loadSubjects() {
    setLoadingSubjects(true);
    try {
      const res = await teacherApi.getSubjects(token);
      setSubjects(res.subjects);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar mata pelajaran.');
    } finally {
      setLoadingSubjects(false);
    }
  }

  async function loadClasses() {
    setLoadingClasses(true);
    try {
      const res = await teacherApi.getClasses(token);
      setClassesList(res.classes);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat daftar kelas sekolah.');
    } finally {
      setLoadingClasses(false);
    }
  }

  useEffect(() => {
    loadTeachers();
    loadSubjects();
    loadClasses();
  }, [token]);

  useEffect(() => {
    const anyModalOpen =
      showTeacherModal ||
      Boolean(revealedCredential) ||
      Boolean(assignTarget) ||
      showImportModal ||
      showSubjectModal ||
      showClassModal ||
      Boolean(deleteTargetTeacher) ||
      Boolean(deleteTargetSubject) ||
      Boolean(deleteTargetClass);
    const anyInlineConfirm = confirmRemoveAssignId !== null;
    if (!anyModalOpen && !anyInlineConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (
          savingTeacher ||
          savingAssign ||
          importing ||
          savingSubject ||
          savingClass ||
          busyTeacherId !== null ||
          busySubjectId !== null ||
          busyClassId !== null
        )
          return;
        if (showTeacherModal) {
          setShowTeacherModal(false);
          return;
        }
        if (revealedCredential) {
          setRevealedCredential(null);
          return;
        }
        if (assignTarget) {
          setAssignTarget(null);
          return;
        }
        if (showImportModal) {
          setShowImportModal(false);
          return;
        }
        if (showSubjectModal) {
          setShowSubjectModal(false);
          return;
        }
        if (showClassModal) {
          setShowClassModal(false);
          return;
        }
        if (deleteTargetTeacher) {
          setDeleteTargetTeacher(null);
          return;
        }
        if (deleteTargetSubject) {
          setDeleteTargetSubject(null);
          return;
        }
        if (deleteTargetClass) {
          setDeleteTargetClass(null);
          return;
        }
        setConfirmRemoveAssignId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showTeacherModal,
    revealedCredential,
    assignTarget,
    showImportModal,
    showSubjectModal,
    showClassModal,
    deleteTargetTeacher,
    deleteTargetSubject,
    deleteTargetClass,
    savingTeacher,
    savingAssign,
    importing,
    savingSubject,
    savingClass,
    busyTeacherId,
    busySubjectId,
    busyClassId,
    confirmRemoveAssignId,
  ]);

  // --- Teacher CRUD Handlers ---
  function openCreateTeacherModal() {
    setEditingTeacher(null);
    setFormName('');
    setFormNip('');
    setFormRole('TEACHER');
    setFormPassword('');
    setShowFormPassword(false);
    setTeacherModalError(null);
    setShowTeacherModal(true);
  }

  function openEditTeacherModal(t: TeacherAccountRecord) {
    setEditingTeacher(t);
    setFormName(t.name);
    setFormNip(t.nip);
    setFormRole(t.role);
    setFormPassword('');
    setShowFormPassword(false);
    setTeacherModalError(null);
    setShowTeacherModal(true);
  }

  async function handleSaveTeacher(e: React.FormEvent) {
    e.preventDefault();
    if (savingTeacher) return;
    setTeacherModalError(null);
    setSavingTeacher(true);
    try {
      const normalizedNip = formNip.trim().toLowerCase();
      if (editingTeacher) {
        await teacherApi.updateAdminTeacher(token, editingTeacher.id, {
          name: formName.trim(),
          nip: normalizedNip,
          role: formRole,
          ...(formPassword.trim() ? { newPassword: formPassword } : {}),
        });
        setShowTeacherModal(false);
        toast.success(`Data akun "${formName.trim()}" berhasil diperbarui.`);
        await loadTeachers();
        await onContextChanged();
      } else {
        if (formPassword.length < 6) {
          setTeacherModalError('Kata sandi awal minimal 6 karakter.');
          setSavingTeacher(false);
          return;
        }
        await teacherApi.createAdminTeacher(token, {
          name: formName.trim(),
          nip: normalizedNip,
          password: formPassword,
          role: formRole,
        });
        setShowTeacherModal(false);
        toast.success(`Akun guru "${formName.trim()}" berhasil dibuat.`);
        setRevealedCredential({
          name: formName.trim(),
          nip: normalizedNip,
          password: formPassword,
          title: 'Akun Guru Baru Berhasil Dibuat',
        });
        await loadTeachers();
      }
    } catch (err) {
      setTeacherModalError(err instanceof Error ? err.message : 'Gagal menyimpan data guru.');
    } finally {
      setSavingTeacher(false);
    }
  }

  async function handleDeleteTeacher(id: number) {
    if (busyTeacherId !== null) return;
    setBusyTeacherId(id);
    try {
      await teacherApi.deleteAdminTeacher(token, id);
      setDeleteTargetTeacher(null);
      toast.success('Akun guru berhasil dihapus.');
      await loadTeachers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus akun guru.');
    } finally {
      setBusyTeacherId(null);
    }
  }

  function toggleRevealTeacherPassword(teacherId: number) {
    setRevealedPasswordIds((prev) => ({
      ...prev,
      [teacherId]: !prev[teacherId],
    }));
  }

  // --- Assignment Handlers ---
  function openAssignModal(t: TeacherAccountRecord) {
    setAssignTarget(t);
    setAssignError(null);
    setAssignSubjectIds([]);
    setAssignClassIds([]);
  }

  function toggleAssignSubject(id: number) {
    setAssignSubjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAssignClass(id: number) {
    setAssignClassIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTarget || savingAssign) return;
    if (assignSubjectIds.length === 0 || assignClassIds.length === 0) {
      setAssignError('Pilih minimal 1 mata pelajaran dan 1 kelas.');
      return;
    }
    setSavingAssign(true);
    setAssignError(null);
    try {
      const res = await teacherApi.addTeacherAssignmentsBulk(
        token,
        assignTarget.id,
        assignSubjectIds,
        assignClassIds
      );
      const teacherName = assignTarget.name;
      setAssignTarget(null);
      if (res.createdCount === 0) {
        toast.info(`Semua kombinasi mapel & kelas yang dipilih sudah ditugaskan sebelumnya untuk ${teacherName}.`);
      } else if (res.skippedCount > 0) {
        toast.success(
          `${res.createdCount} penugasan baru ditambahkan untuk ${teacherName} (${res.skippedCount} sudah ada dilewati).`
        );
      } else {
        toast.success(`${res.createdCount} penugasan mapel/kelas ditambahkan untuk ${teacherName}.`);
      }
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Gagal menambahkan penugasan.');
    } finally {
      setSavingAssign(false);
    }
  }

  async function handleRemoveAssignment(assignmentId: number) {
    if (busyAssignId !== null) return;
    setBusyAssignId(assignmentId);
    try {
      await teacherApi.deleteTeacherAssignment(token, assignmentId);
      setConfirmRemoveAssignId(null);
      toast.success('Penugasan mapel/kelas berhasil dihapus.');
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus penugasan.');
    } finally {
      setBusyAssignId(null);
    }
  }

  // --- CSV Import Handlers ---
  function openImportModal() {
    setImportError(null);
    setImportResult(null);
    setImportFileName(null);
    setImportModalTab('input');
    setShowImportModal(true);
  }

  function handleDownloadTemplate() {
    const blob = new Blob(['\uFEFF' + TEACHER_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-import-guru-examflow.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    setImportError(null);
    try {
      const content = await file.text();
      setImportText(content);
    } catch {
      setImportError('Gagal membaca file CSV yang dipilih.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleImportTeachersSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (importing) return;
    if (!importText.trim()) {
      setImportError('Tempel data guru atau unggah file CSV terlebih dahulu.');
      return;
    }
    setImporting(true);
    setImportError(null);
    try {
      const res = await teacherApi.importAdminTeachers(token, {
        rawText: importText,
        updateExisting,
      });
      setImportResult(res);
      setImportModalTab('result');
      toast.success(
        `Impor selesai: ${res.summary.createdCount} akun baru, ${res.summary.updatedCount} diperbarui.`
      );
      await loadTeachers();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal mengimpor data guru.');
    } finally {
      setImporting(false);
    }
  }

  function handleCopyBatchCredentials() {
    if (!importResult || importResult.importedCredentials.length === 0) return;
    const text = importResult.importedCredentials
      .map((c) => `${c.name}\t${c.nip}\t${c.role}\t${c.password}`)
      .join('\n');
    navigator.clipboard?.writeText(`Nama\tNIP / ID Login\tRole\tKata Sandi\n${text}`);
    setCopiedBatchCreds(true);
    setTimeout(() => setCopiedBatchCreds(false), 1800);
  }

  function handleDownloadBatchCredentialsCsv() {
    if (!importResult || importResult.importedCredentials.length === 0) return;
    const rows = [
      'Nama Lengkap,NIP / ID Login,Role,Kata Sandi,Status',
      ...importResult.importedCredentials.map((c) =>
        [c.name, c.nip, c.role, c.password, c.action]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kredensial-guru-examflow.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // --- Subject CRUD Handlers ---
  function openCreateSubjectModal() {
    setEditingSubject(null);
    setSubjCode('');
    setSubjName('');
    setSubjectModalError(null);
    setShowSubjectModal(true);
  }

  function openEditSubjectModal(subj: SubjectItem) {
    setEditingSubject(subj);
    setSubjCode(subj.code);
    setSubjName(subj.name);
    setSubjectModalError(null);
    setShowSubjectModal(true);
  }

  async function handleSaveSubject(e: React.FormEvent) {
    e.preventDefault();
    if (savingSubject) return;
    setSubjectModalError(null);
    setSavingSubject(true);
    try {
      if (editingSubject) {
        await teacherApi.updateSubject(token, editingSubject.id, {
          code: subjCode,
          name: subjName,
          description: editingSubject.description || '',
        });
        toast.success(`Mata pelajaran "${subjName.trim()}" berhasil diperbarui.`);
      } else {
        await teacherApi.createSubject(token, {
          code: subjCode,
          name: subjName,
          description: '',
        });
        toast.success(`Mata pelajaran "${subjName.trim()}" berhasil ditambahkan.`);
      }
      setShowSubjectModal(false);
      await loadSubjects();
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      setSubjectModalError(err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran.');
    } finally {
      setSavingSubject(false);
    }
  }

  async function handleDeleteSubject(subjId: number) {
    if (busySubjectId !== null) return;
    setBusySubjectId(subjId);
    try {
      await teacherApi.deleteSubject(token, subjId);
      setDeleteTargetSubject(null);
      toast.success('Mata pelajaran telah dihapus.');
      await loadSubjects();
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus mata pelajaran.');
    } finally {
      setBusySubjectId(null);
    }
  }

  // --- Class CRUD Handlers ---
  function inferGradeFromClassName(rawName: string): number | null {
    const match = rawName.trim().replace(/^KELAS\s+/i, '').match(/^(\d{1,2})/);
    if (!match) return null;
    const parsed = Number(match[1]);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 12) return null;
    return parsed;
  }

  function openCreateClassModal() {
    setEditingClass(null);
    setClassNameInput('');
    setClassGradeInput(8);
    setClassModalError(null);
    setShowClassModal(true);
  }

  function openEditClassModal(cls: ClassItem) {
    setEditingClass(cls);
    setClassNameInput(cls.name);
    setClassGradeInput(cls.grade_level);
    setClassModalError(null);
    setShowClassModal(true);
  }

  function handleClassNameChange(val: string) {
    const clean = val.toUpperCase();
    setClassNameInput(clean);
    const inferred = inferGradeFromClassName(clean);
    if (inferred !== null) {
      setClassGradeInput(inferred);
    }
  }

  async function handleSaveClass(e: React.FormEvent) {
    e.preventDefault();
    if (savingClass) return;
    setClassModalError(null);
    setSavingClass(true);
    try {
      const normalizedName = classNameInput.trim().toUpperCase().replace(/^KELAS\s+/i, '');
      if (editingClass) {
        await teacherApi.updateClass(token, editingClass.id, {
          name: normalizedName,
          gradeLevel: classGradeInput,
        });
        toast.success(`Kelas "${normalizedName}" berhasil diperbarui.`);
      } else {
        await teacherApi.createClass(token, {
          name: normalizedName,
          gradeLevel: classGradeInput,
        });
        toast.success(`Kelas "${normalizedName}" berhasil ditambahkan.`);
      }
      setShowClassModal(false);
      await loadClasses();
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      setClassModalError(err instanceof Error ? err.message : 'Gagal menyimpan data kelas.');
    } finally {
      setSavingClass(false);
    }
  }

  async function handleDeleteClass(clsId: number) {
    if (busyClassId !== null) return;
    setBusyClassId(clsId);
    try {
      await teacherApi.deleteClass(token, clsId);
      setDeleteTargetClass(null);
      toast.success('Kelas telah dihapus dari daftar master.');
      await loadClasses();
      await loadTeachers();
      await onContextChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menghapus kelas.');
    } finally {
      setBusyClassId(null);
    }
  }

  const filteredTeachers = teachers.filter((t) => {
    if (roleFilter !== 'ALL' && t.role !== roleFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      return t.name.toLowerCase().includes(q) || t.nip.toLowerCase().includes(q);
    }
    return true;
  });

  const adminCount = teachers.filter((t) => t.role === 'ADMIN').length;
  const teacherCount = teachers.filter((t) => t.role === 'TEACHER').length;

  return (
    <div className="space-y-6">
      {/* Header & Sub-tab Switcher */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-slate-900">
            Administrasi Guru, Mata Pelajaran &amp; Kelas
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Kelola akun guru secara terpusat (tanpa registrasi terbuka), atur penugasan kelas/mapel, serta perbarui daftar mata pelajaran dan kelas sekolah.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="inline-flex flex-nowrap items-center bg-slate-100 p-1 rounded-lg max-w-full overflow-x-auto no-scrollbar shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('teachers')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'teachers'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
              Akun Guru ({teachers.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('subjects')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'subjects'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Mata Pelajaran ({subjects.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('classes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'classes'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
              Kelas ({classesList.length})
            </button>
          </div>
        </div>
      </div>

      {/* ========================== */}
      {/* TAB 1: MANAJEMEN GURU       */}
      {/* ========================== */}
      {subTab === 'teachers' && (
        <div className="space-y-5">
          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 leading-tight">Total Akun Terdaftar</div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {teachers.length}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 leading-tight">Admin Sekolah</div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-blue-700 tabular-nums mt-1">
                {adminCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 flex flex-col justify-between">
              <div className="text-[11px] sm:text-xs font-medium text-slate-500 leading-tight">Guru Mata Pelajaran</div>
              <div className="font-mono text-xl sm:text-2xl font-bold text-slate-900 tabular-nums mt-1">
                {teacherCount}
              </div>
            </div>
          </div>

          {/* Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 xl:gap-2">
            <div className="w-full xl:w-auto xl:flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="relative w-full sm:flex-1 sm:min-w-[160px] sm:max-w-[260px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama atau NIP / ID guru..."
                  className="w-full pl-8 pr-6 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="p-0.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Hapus pencarian guru"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <select
                aria-label="Filter Peran"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'ALL' | 'ADMIN' | 'TEACHER')}
                className="w-full sm:w-40 shrink-0 px-2.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700 truncate"
              >
                <option value="ALL">Semua Peran</option>
                <option value="TEACHER">Guru (TEACHER)</option>
                <option value="ADMIN">Admin (ADMIN)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-1.5 w-full xl:w-auto xl:shrink-0">
              <button
                type="button"
                onClick={openImportModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors text-center leading-tight sm:whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                <span>Import CSV Guru</span>
              </button>
              <button
                type="button"
                onClick={openCreateTeacherModal}
                className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors text-center leading-tight sm:whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tambah Guru</span>
              </button>
            </div>
          </div>

          {/* Teachers Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingTeachers ? (
              <div className="p-8 space-y-3">
                <div className="h-5 bg-slate-100 rounded w-1/3 animate-pulse" />
                <div className="h-24 bg-slate-100 rounded w-full animate-pulse" />
              </div>
            ) : filteredTeachers.length === 0 ? (
              <div className="p-10 text-center">
                <Users className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">Tidak ada akun guru yang cocok</p>
                <p className="text-xs text-slate-500 mt-1">Ubah filter pencarian atau tambahkan guru baru.</p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {filteredTeachers.map((t) => {
                    const isSelf = t.id === currentTeacherId;
                    const isBusy = busyTeacherId === t.id;
                    const assignments = t.assignments || [];
                    const isPasswordVisible = Boolean(revealedPasswordIds[t.id]);
                    return (
                      <div key={t.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-900">{t.name}</span>
                              {isSelf && (
                                <span className="text-[10px] font-semibold text-blue-700">
                                  (Akun Anda)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">{t.nip}</div>
                          </div>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                              t.role === 'ADMIN'
                                ? 'text-blue-700 bg-blue-50 border-blue-200'
                                : 'text-slate-700 bg-slate-100 border-slate-200'
                            }`}
                          >
                            {t.role === 'ADMIN' ? 'Admin' : 'Guru'}
                          </span>
                        </div>

                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <div className="text-[10px] text-slate-400">Kata Sandi</div>
                            <div className="mt-0.5">
                              {t.role === 'ADMIN' ? (
                                <span className="text-[11px] font-medium text-slate-400">Dilindungi</span>
                              ) : t.plain_password ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span
                                    className={`font-mono tracking-wider ${
                                      isPasswordVisible ? 'font-bold text-blue-700' : 'text-slate-600'
                                    }`}
                                  >
                                    {isPasswordVisible ? t.plain_password : '••••••'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleRevealTeacherPassword(t.id)}
                                    className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                    aria-label={
                                      isPasswordVisible
                                        ? `Tutup kata sandi ${t.name}`
                                        : `Lihat kata sandi ${t.name}`
                                    }
                                  >
                                    {isPasswordVisible ? (
                                      <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">Belum terekam</span>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[10px] text-slate-400">Paket Ujian</div>
                            <div className="font-mono font-semibold text-slate-800 tabular-nums mt-0.5">
                              {t.package_count ?? 0}
                            </div>
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
                            Penugasan Mapel &amp; Kelas
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {assignments.length === 0 ? (
                              <span className="text-[11px] text-slate-400">Belum ada penugasan</span>
                            ) : (
                              assignments.map((a) => (
                                <span
                                  key={a.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-700"
                                >
                                  <span>
                                    {a.subject_code} · {a.class_name}
                                  </span>
                                  {confirmRemoveAssignId === a.id ? (
                                    <span className="inline-flex items-center gap-1 ml-1 pl-1 border-l border-slate-300">
                                      <button
                                        type="button"
                                        disabled={busyAssignId === a.id}
                                        onClick={() => handleRemoveAssignment(a.id)}
                                        className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded cursor-pointer"
                                      >
                                        {busyAssignId === a.id ? '...' : 'Hapus'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busyAssignId === a.id}
                                        onClick={() => setConfirmRemoveAssignId(null)}
                                        className="px-1 py-0.5 text-[10px] font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                                      >
                                        Batal
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={busyAssignId === a.id}
                                      onClick={() => setConfirmRemoveAssignId(a.id)}
                                      className="text-slate-400 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                                      aria-label={`Hapus penugasan ${a.subject_code} ${a.class_name}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              ))
                            )}
                            <button
                              type="button"
                              onClick={() => openAssignModal(t)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              Tugaskan
                            </button>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditTeacherModal(t)}
                            className="inline-flex items-center justify-center min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setDeleteTargetTeacher(t)}
                              className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-red-600 bg-red-50/70 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                              aria-label={`Hapus akun ${t.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Tablet & Desktop Table (md+) */}
                <div className="hidden md:block">
                  <div className="flex xl:hidden items-center justify-between px-4 py-2 bg-slate-50/80 border-b border-slate-200 text-[11px] text-slate-500">
                    <span>Geser tabel ke samping untuk melihat penugasan &amp; tombol aksi</span>
                    <span className="font-mono" aria-hidden="true">→</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] xl:min-w-0 text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          <th className="py-3 px-4">Nama &amp; NIP / ID</th>
                          <th className="py-3 px-4">Peran</th>
                          <th className="py-3 px-4">Kata Sandi</th>
                          <th className="py-3 px-4">Penugasan Mapel &amp; Kelas</th>
                          <th className="py-3 px-4 text-right">Paket Ujian</th>
                          <th className="py-3 px-4 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTeachers.map((t) => {
                          const isSelf = t.id === currentTeacherId;
                          const isBusy = busyTeacherId === t.id;
                          const assignments = t.assignments || [];
                          const isPasswordVisible = Boolean(revealedPasswordIds[t.id]);
                          return (
                            <tr key={t.id} className="hover:bg-slate-50/70 align-top">
                              <td className="py-3.5 px-4">
                                <div className="font-semibold text-slate-900 flex items-center gap-2">
                                  <span>{t.name}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-semibold text-blue-700">
                                      (Akun Anda)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 mt-0.5">{t.nip}</div>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                <span
                                  className={`text-xs font-semibold ${
                                    t.role === 'ADMIN' ? 'text-blue-700' : 'text-slate-700'
                                  }`}
                                >
                                  {t.role === 'ADMIN' ? 'Admin Sekolah' : 'Guru Mapel'}
                                </span>
                              </td>

                              <td className="py-3.5 px-4 whitespace-nowrap">
                                {t.role === 'ADMIN' ? (
                                  <span className="text-[11px] font-medium text-slate-400">Dilindungi</span>
                                ) : t.plain_password ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <span
                                      className={`font-mono tracking-wider ${
                                        isPasswordVisible ? 'font-bold text-blue-700' : 'text-slate-500'
                                      }`}
                                    >
                                      {isPasswordVisible ? t.plain_password : '••••••'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleRevealTeacherPassword(t.id)}
                                      className="p-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                                      title={isPasswordVisible ? 'Tutup kata sandi' : 'Lihat kata sandi'}
                                      aria-label={
                                        isPasswordVisible
                                          ? `Tutup kata sandi ${t.name}`
                                          : `Lihat kata sandi ${t.name}`
                                      }
                                    >
                                      {isPasswordVisible ? (
                                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                    </button>
                                  </div>
                                ) : (
                                  <span
                                    className="text-[11px] text-slate-400"
                                    title="Perbarui kata sandi 1x lewat Edit atau saat guru login agar tersimpan"
                                  >
                                    Belum terekam
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {assignments.length === 0 ? (
                                    <span className="text-[11px] text-slate-400">Belum ada penugasan</span>
                                  ) : (
                                    assignments.map((a) => (
                                      <span
                                        key={a.id}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[11px] text-slate-700"
                                      >
                                        <span>
                                          {a.subject_code} · {a.class_name}
                                        </span>
                                        {confirmRemoveAssignId === a.id ? (
                                          <span className="inline-flex items-center gap-1 ml-1 pl-1 border-l border-slate-300">
                                            <button
                                              type="button"
                                              disabled={busyAssignId === a.id}
                                              onClick={() => handleRemoveAssignment(a.id)}
                                              className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded cursor-pointer"
                                            >
                                              {busyAssignId === a.id ? '...' : 'Hapus'}
                                            </button>
                                            <button
                                              type="button"
                                              disabled={busyAssignId === a.id}
                                              onClick={() => setConfirmRemoveAssignId(null)}
                                              className="px-1 py-0.5 text-[10px] font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                                            >
                                              Batal
                                            </button>
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={busyAssignId === a.id}
                                            onClick={() => setConfirmRemoveAssignId(a.id)}
                                            className="text-slate-400 hover:text-red-600 disabled:opacity-50 cursor-pointer"
                                            title="Hapus penugasan"
                                            aria-label={`Hapus penugasan ${a.subject_code} ${a.class_name}`}
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        )}
                                      </span>
                                    ))
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openAssignModal(t)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                                  >
                                    <Link2 className="w-3 h-3" />
                                    Tugaskan
                                  </button>
                                </div>
                              </td>

                              <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-800 tabular-nums whitespace-nowrap">
                                {t.package_count ?? 0}
                              </td>

                              <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openEditTeacherModal(t)}
                                    className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                                    title="Edit Data Guru"
                                  >
                                    Edit
                                  </button>
                                  {!isSelf && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => setDeleteTargetTeacher(t)}
                                      className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                                      title="Hapus Akun Guru"
                                      aria-label={`Hapus akun ${t.name}`}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================== */}
      {/* TAB 2: MASTER MATA PELAJARAN */}
      {/* ========================== */}
      {subTab === 'subjects' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">Daftar Mata Pelajaran Sekolah</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mata pelajaran yang ditambahkan langsung tersedia saat membuat paket ujian dan menugaskan guru.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateSubjectModal}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              Tambah Mata Pelajaran
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingSubjects ? (
              <div className="p-8 space-y-3">
                <div className="h-5 bg-slate-100 rounded w-1/3 animate-pulse" />
                <div className="h-20 bg-slate-100 rounded w-full animate-pulse" />
              </div>
            ) : subjects.length === 0 ? (
              <div className="p-10 text-center">
                <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">Belum ada mata pelajaran</p>
                <p className="text-xs text-slate-500 mt-1">Tambahkan mata pelajaran pertama untuk mulai membuat paket ujian.</p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {subjects.map((subj) => {
                    const pkgCount = subj.package_count ?? 0;
                    const qCount = subj.question_count ?? 0;
                    const isBusy = busySubjectId === subj.id;
                    return (
                      <div key={subj.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-blue-700">{subj.code}</span>
                            <span className="text-sm font-semibold text-slate-900 truncate">{subj.name}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
                            {pkgCount} Paket Ujian · {qCount} Soal
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditSubjectModal(subj)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={pkgCount > 0 || isBusy}
                            onClick={() => setDeleteTargetSubject(subj)}
                            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                            aria-label={`Hapus mata pelajaran ${subj.name}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Tablet & Desktop Table (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[540px] sm:min-w-0 text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Kode</th>
                        <th className="py-3 px-4">Nama Mata Pelajaran</th>
                        <th className="py-3 px-4 text-right">Paket Ujian</th>
                        <th className="py-3 px-4 text-right">Total Soal</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subjects.map((subj) => {
                        const pkgCount = subj.package_count ?? 0;
                        const qCount = subj.question_count ?? 0;
                        const isBusy = busySubjectId === subj.id;
                        return (
                          <tr key={subj.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                              {subj.code}
                            </td>
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{subj.name}</td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-800 tabular-nums">
                              {pkgCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                              {qCount}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => openEditSubjectModal(subj)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                                  title="Edit Mata Pelajaran"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={pkgCount > 0 || isBusy}
                                  onClick={() => setDeleteTargetSubject(subj)}
                                  className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                                  title={
                                    pkgCount > 0
                                      ? `Tidak dapat dihapus karena masih digunakan ${pkgCount} paket ujian`
                                      : 'Hapus Mata Pelajaran'
                                  }
                                  aria-label={`Hapus mata pelajaran ${subj.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================== */}
      {/* TAB 3: MASTER KELAS        */}
      {/* ========================== */}
      {subTab === 'classes' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">Daftar Kelas Sekolah</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kelas yang terdaftar otomatis muncul di filter siswa, formulir tambah/edit siswa, penugasan guru, dan pembuatan paket ujian.
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateClassModal}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              Tambah Kelas
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingClasses ? (
              <div className="p-8 space-y-3">
                <div className="h-5 bg-slate-100 rounded w-1/3 animate-pulse" />
                <div className="h-20 bg-slate-100 rounded w-full animate-pulse" />
              </div>
            ) : classesList.length === 0 ? (
              <div className="p-10 text-center">
                <GraduationCap className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-800">Belum ada kelas terdaftar</p>
                <p className="text-xs text-slate-500 mt-1">Tambahkan kelas pertama (misal: 7A, 8A, 9A) untuk mengelompokkan siswa.</p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-100">
                  {classesList.map((cls) => {
                    const stCount = cls.student_count ?? 0;
                    const pkgCount = cls.package_count ?? 0;
                    const isInUse = stCount > 0 || pkgCount > 0;
                    const isBusy = busyClassId === cls.id;
                    return (
                      <div key={cls.id} className="p-4 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-slate-900">
                              Kelas {cls.name}
                            </span>
                            <span className="text-[11px] text-slate-500 tabular-nums">
                              · Tingkat {cls.grade_level}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums mt-1">
                            {stCount} Siswa · {pkgCount} Paket Ujian
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openEditClassModal(cls)}
                            className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={isInUse || isBusy}
                            onClick={() => setDeleteTargetClass(cls)}
                            className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                            aria-label={`Hapus kelas ${cls.name}`}
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Tablet & Desktop Table (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full min-w-[540px] sm:min-w-0 text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Nama Kelas</th>
                        <th className="py-3 px-4">Tingkat</th>
                        <th className="py-3 px-4 text-right">Jumlah Siswa</th>
                        <th className="py-3 px-4 text-right">Paket Ujian</th>
                        <th className="py-3 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {classesList.map((cls) => {
                        const stCount = cls.student_count ?? 0;
                        const pkgCount = cls.package_count ?? 0;
                        const isInUse = stCount > 0 || pkgCount > 0;
                        const isBusy = busyClassId === cls.id;
                        return (
                          <tr key={cls.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                              Kelas {cls.name}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 tabular-nums">
                              Tingkat {cls.grade_level}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-800 tabular-nums">
                              {stCount}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-slate-600 tabular-nums">
                              {pkgCount}
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => openEditClassModal(cls)}
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                                  title="Edit Kelas"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={isInUse || isBusy}
                                  onClick={() => setDeleteTargetClass(cls)}
                                  className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                                  title={
                                    isInUse
                                      ? `Tidak dapat dihapus karena masih memiliki ${stCount} siswa dan ${pkgCount} paket ujian`
                                      : 'Hapus Kelas'
                                  }
                                  aria-label={`Hapus kelas ${cls.name}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Guru */}
      {showTeacherModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingTeacher ? 'Edit Akun Guru' : 'Tambah Akun Guru Baru'}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target !== e.currentTarget || savingTeacher) return;
            const isDirty = editingTeacher
              ? formName.trim() !== editingTeacher.name ||
                formNip.trim().toLowerCase() !== editingTeacher.nip ||
                formRole !== editingTeacher.role ||
                Boolean(formPassword)
              : Boolean(formName.trim() || formNip.trim() || formPassword);
            if (!isDirty) setShowTeacherModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingTeacher ? 'Edit Akun Guru' : 'Tambah Akun Guru Baru'}
              </h3>
              <button
                type="button"
                disabled={savingTeacher}
                onClick={() => setShowTeacherModal(false)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {teacherModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {teacherModalError}
              </div>
            )}

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap &amp; Gelar</label>
                <input
                  type="text"
                  required
                  autoCapitalize="characters"
                  value={formName}
                  onChange={(e) => handleUppercaseChange(e, setFormName)}
                  placeholder="Contoh: SITI AMINAH, S.PD."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">NIP / ID Login</label>
                <input
                  type="text"
                  required
                  value={formNip}
                  onChange={(e) => setFormNip(e.target.value)}
                  placeholder="Contoh: 198504122010011001, 252500, atau admin"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Fleksibel: dapat diisi NIP, NIY, kode pegawai, atau ID khusus Admin (tanpa spasi).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Peran Akun</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as 'TEACHER' | 'ADMIN')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="TEACHER">Guru Mapel (TEACHER)</option>
                  <option value="ADMIN">Admin Sekolah (ADMIN)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {editingTeacher ? 'Kata Sandi Baru (Opsional — kosongkan jika tidak diubah)' : 'Kata Sandi Awal'}
                </label>
                <div className="relative">
                  <input
                    type={showFormPassword ? 'text' : 'password'}
                    required={!editingTeacher}
                    minLength={6}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={editingTeacher ? 'Kosongkan jika tetap' : 'Minimal 6 karakter'}
                    className="w-full pl-3.5 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPassword((p) => !p)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded cursor-pointer"
                    aria-label={showFormPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showFormPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingTeacher}
                  onClick={() => setShowTeacherModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTeacher}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingTeacher ? 'Menyimpan...' : editingTeacher ? 'Simpan Perubahan' : 'Buat Akun Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Kredensial Guru Baru */}
      {revealedCredential && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={revealedCredential.title}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRevealedCredential(null);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-sm p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <h3 className="font-display text-base font-bold text-slate-900">{revealedCredential.title}</h3>
            <p className="text-xs text-slate-500 mt-1">
              Berikan kredensial berikut kepada guru yang bersangkutan. Guru dapat mengganti kata sandinya sendiri setelah login.
            </p>

            <div className="mt-4 p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
              <div>
                <div className="text-[11px] text-slate-500">Nama</div>
                <div className="font-semibold text-slate-900">{revealedCredential.name}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">NIP / ID Login</div>
                <div className="font-mono text-slate-800">{revealedCredential.nip}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500">Kata Sandi</div>
                <div className="font-mono text-lg font-bold text-blue-700 tracking-wide">
                  {revealedCredential.password}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `NIP / ID Login: ${revealedCredential.nip}\nKata Sandi: ${revealedCredential.password}`
                  );
                  setCopiedCredential(true);
                  setTimeout(() => setCopiedCredential(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {copiedCredential ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCredential ? 'Tersalin' : 'Salin Kredensial'}
              </button>
              <button
                type="button"
                onClick={() => setRevealedCredential(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Penugasan Mapel & Kelas (Multi-Select) */}
      {assignTarget && (() => {
        const existingKeys = new Set(
          (assignTarget.assignments || []).map((a) => `${a.subject_id}-${a.class_id}`)
        );
        const totalPairs = assignSubjectIds.length * assignClassIds.length;
        let newPairsCount = 0;
        for (const sid of assignSubjectIds) {
          for (const cid of assignClassIds) {
            if (!existingKeys.has(`${sid}-${cid}`)) newPairsCount++;
          }
        }
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Tugaskan Mapel dan Kelas"
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !savingAssign) setAssignTarget(null);
            }}
          >
            <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
              <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">Tugaskan Mapel &amp; Kelas</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{assignTarget.name}</p>
                </div>
                <button
                  type="button"
                  disabled={savingAssign}
                  onClick={() => setAssignTarget(null)}
                  className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddAssignment} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
                {assignError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                    {assignError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Mata Pelajaran ({assignSubjectIds.length} dipilih)
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAssignSubjectIds(subjects.map((s) => s.id))}
                        className="font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      {assignSubjectIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAssignSubjectIds([])}
                          className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50">
                    {subjects.map((s) => {
                      const checked = assignSubjectIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAssignSubject(s.id)}
                            className="rounded border-slate-300 text-blue-700 shrink-0"
                          />
                          <span className="truncate">
                            {s.name} <span className="text-[10px] text-slate-500">({s.code})</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Kelas ({assignClassIds.length} dipilih)
                    </label>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setAssignClassIds(classesList.map((c) => c.id))}
                        className="font-semibold text-blue-700 hover:underline cursor-pointer"
                      >
                        Pilih Semua
                      </button>
                      {assignClassIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setAssignClassIds([])}
                          className="font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 grid grid-cols-2 sm:grid-cols-3 gap-1.5 bg-slate-50">
                    {classesList.map((c) => {
                      const checked = assignClassIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAssignClass(c.id)}
                            className="rounded border-slate-300 text-blue-700 shrink-0"
                          />
                          <span className="truncate">Kelas {c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-600">
                  {totalPairs === 0 ? (
                    <span>Centang minimal 1 mata pelajaran dan 1 kelas untuk menambahkan penugasan.</span>
                  ) : (
                    <span>
                      Total <strong>{totalPairs}</strong> kombinasi dipilih ·{' '}
                      <strong className="text-blue-700">{newPairsCount} penugasan baru</strong> akan ditambahkan
                      {totalPairs - newPairsCount > 0 ? ` (${totalPairs - newPairsCount} sudah ada dilewati)` : ''}.
                    </span>
                  )}
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={savingAssign}
                    onClick={() => setAssignTarget(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 disabled:opacity-50 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingAssign || assignSubjectIds.length === 0 || assignClassIds.length === 0}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                  >
                    {savingAssign
                      ? 'Menyimpan...'
                      : newPairsCount > 0
                        ? `Simpan (${newPairsCount} Penugasan)`
                        : 'Simpan Penugasan'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal Import CSV Guru */}
      {showImportModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import Akun Guru via CSV"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !importing && !importText.trim()) {
              setShowImportModal(false);
            }
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-5 h-5 text-blue-700 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 truncate">Import Akun Guru via CSV / Excel</h3>
                  <p className="text-xs text-slate-500 truncate">
                    Tambah banyak akun guru sekaligus. Jika kolom password dikosongkan, sistem membuatkan kata sandi acak otomatis.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={importing}
                onClick={() => setShowImportModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 disabled:opacity-50 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {importResult && (
              <div className="px-4 sm:px-6 pt-3 border-b border-slate-200 flex items-center gap-2 bg-slate-50 overflow-x-auto no-scrollbar shrink-0">
                <button
                  type="button"
                  onClick={() => setImportModalTab('input')}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    importModalTab === 'input'
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Input Data CSV
                </button>
                <button
                  type="button"
                  onClick={() => setImportModalTab('result')}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    importModalTab === 'result'
                      ? 'border-blue-700 text-blue-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Hasil Import ({importResult.importedCredentials.length} akun)
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto scrollbar-stable p-4 sm:p-6">
              {importModalTab === 'input' ? (
                <form id="import-teachers-form" onSubmit={handleImportTeachersSubmit} className="space-y-4">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 space-y-2">
                    <div className="font-semibold text-slate-800">Format Kolom (koma / titik-koma / tab Excel):</div>
                    <div className="font-mono text-[11px] bg-white border border-slate-200 rounded px-3 py-2 text-slate-700">
                      Nama Lengkap,NIP / ID Login,Role,Password (Opsional)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Unduh Template CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImportText(TEACHER_CSV_SAMPLE);
                          setImportFileName(null);
                          setImportError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Muat Contoh Data
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleFileSelect}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {importFileName ? `File: ${importFileName}` : 'Pilih File .CSV'}
                      </button>
                    </div>
                  </div>

                  {importError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700 flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{importError}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Data Guru (1 baris = 1 akun guru)
                    </label>
                    <textarea
                      rows={7}
                      value={importText}
                      onChange={(e) => setImportText(e.target.value)}
                      placeholder={'Ahmad Fauzi,198805122015031002,TEACHER,\nDewi Kartika,NIY-202602,TEACHER,guru2026'}
                      className="w-full px-3.5 py-2.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(e) => setUpdateExisting(e.target.checked)}
                      className="rounded border-slate-300 text-blue-700"
                    />
                    Perbarui nama/peran jika NIP / ID guru sudah terdaftar (kata sandi hanya diubah jika kolom password diisi)
                  </label>
                </form>
              ) : (
                importResult && (
                  <div className="space-y-4">
                    <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        Import selesai: <strong>{importResult.summary.createdCount}</strong> akun baru,{' '}
                        <strong>{importResult.summary.updatedCount}</strong> diperbarui,{' '}
                        <strong>{importResult.summary.skippedCount}</strong> dilewati,{' '}
                        <strong>{importResult.summary.errorCount}</strong> gagal.
                      </span>
                    </div>

                    {importResult.importedCredentials.length > 0 && (
                      <div className="border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-slate-900">
                            Daftar Kredensial Akun Guru ({importResult.importedCredentials.length})
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleCopyBatchCredentials}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                              {copiedBatchCreds ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              {copiedBatchCreds ? 'Tersalin' : 'Salin Semua'}
                            </button>
                            <button
                              type="button"
                              onClick={handleDownloadBatchCredentialsCsv}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Unduh CSV Kredensial
                            </button>
                          </div>
                        </div>
                        <div className="max-h-56 overflow-auto scrollbar-stable">
                          <table className="w-full min-w-[540px] sm:min-w-0 text-left border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-white text-[11px] font-semibold text-slate-500">
                                <th className="py-2 px-4">Nama</th>
                                <th className="py-2 px-4">NIP / ID Login</th>
                                <th className="py-2 px-4">Role</th>
                                <th className="py-2 px-4">Kata Sandi</th>
                                <th className="py-2 px-4 text-right">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {importResult.importedCredentials.map((c) => (
                                <tr key={`${c.nip}-${c.action}`}>
                                  <td className="py-2 px-4 font-semibold text-slate-900">{c.name}</td>
                                  <td className="py-2 px-4 font-mono text-slate-600">{c.nip}</td>
                                  <td className="py-2 px-4 text-slate-700">{c.role}</td>
                                  <td className="py-2 px-4 font-mono font-bold text-blue-700">{c.password}</td>
                                  <td className="py-2 px-4 text-right text-[11px] font-semibold text-slate-600">
                                    {c.action === 'UPDATED' ? 'Diperbarui' : 'Baru'}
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
                          <div key={`${s.lineNumber}-${s.nip}`} className="font-mono text-[11px]">
                            Baris {s.lineNumber} ({s.nip}): {s.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    {importResult.errors.length > 0 && (
                      <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 space-y-1">
                        <div className="font-semibold">Baris Gagal Diproses:</div>
                        {importResult.errors.map((errItem) => (
                          <div key={errItem.lineNumber} className="font-mono text-[11px]">
                            Baris {errItem.lineNumber}: {errItem.reason}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>

            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
              <span className="text-[11px] text-slate-500">
                Format: Nama Lengkap, NIP / ID Login, Role (TEACHER/ADMIN), Password (opsional)
              </span>
              <div className="flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  {importResult ? 'Tutup' : 'Batal'}
                </button>
                <button
                  type="submit"
                  form="import-teachers-form"
                  disabled={importing || !importText.trim() || importModalTab !== 'input'}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {importing ? 'Mengimpor...' : 'Import Akun Guru'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Mata Pelajaran */}
      {showSubjectModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran Baru'}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target !== e.currentTarget || savingSubject) return;
            const isDirty = editingSubject
              ? subjCode !== editingSubject.code || subjName !== editingSubject.name
              : Boolean(subjCode.trim() || subjName.trim());
            if (!isDirty) setShowSubjectModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran Baru'}
              </h3>
              <button
                type="button"
                disabled={savingSubject}
                onClick={() => setShowSubjectModal(false)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {subjectModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {subjectModalError}
              </div>
            )}

            <form onSubmit={handleSaveSubject} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kode Mata Pelajaran (2–16 huruf/angka)
                </label>
                <input
                  type="text"
                  required
                  maxLength={16}
                  value={subjCode}
                  onChange={(e) => setSubjCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                  placeholder="Contoh: FIS, KIM, BING"
                  className="w-full px-3.5 py-2 text-sm font-mono font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  autoCapitalize="characters"
                  value={subjName}
                  onChange={(e) => handleUppercaseChange(e, setSubjName)}
                  placeholder="Contoh: BAHASA INGGRIS"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingSubject}
                  onClick={() => setShowSubjectModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingSubject}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingSubject ? 'Menyimpan...' : editingSubject ? 'Simpan Perubahan' : 'Simpan Mapel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Kelas */}
      {showClassModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingClass ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target !== e.currentTarget || savingClass) return;
            const isDirty = editingClass
              ? classNameInput !== editingClass.name || classGradeInput !== editingClass.grade_level
              : Boolean(classNameInput.trim());
            if (!isDirty) setShowClassModal(false);
          }}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-4 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingClass ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
              </h3>
              <button
                type="button"
                disabled={savingClass}
                onClick={() => setShowClassModal(false)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {classModalError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {classModalError}
              </div>
            )}

            <form onSubmit={handleSaveClass} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Kelas (tanpa kata &ldquo;Kelas&rdquo;)
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={classNameInput}
                  onChange={(e) => handleClassNameChange(e.target.value)}
                  placeholder="Contoh: 7A, 8C, 9B, 10 IPA 1"
                  className="w-full px-3.5 py-2 text-sm font-mono font-bold border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tingkat Kelas (1–12)</label>
                <select
                  value={classGradeInput}
                  onChange={(e) => setClassGradeInput(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => (
                    <option key={g} value={g}>
                      Tingkat {g}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  disabled={savingClass}
                  onClick={() => setShowClassModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingClass}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingClass ? 'Menyimpan...' : editingClass ? 'Simpan Perubahan' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Akun Guru */}
      {deleteTargetTeacher && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Akun Guru"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && busyTeacherId === null) {
              setDeleteTargetTeacher(null);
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
                  <h3 className="font-display text-base font-bold text-slate-900">Hapus Akun Guru?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Akun guru dan seluruh penugasan mapel/kelasnya akan dihapus permanen. Paket ujian yang pernah dibuat tetap tersimpan di sistem.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyTeacherId !== null}
                onClick={() => setDeleteTargetTeacher(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Tutup konfirmasi hapus akun guru"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-semibold text-slate-900">{deleteTargetTeacher.name}</div>
              <div className="text-slate-600 font-mono">
                NIP/ID: {deleteTargetTeacher.nip} · Role: {deleteTargetTeacher.role === 'ADMIN' ? 'Admin' : 'Guru'}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={busyTeacherId !== null}
                onClick={() => setDeleteTargetTeacher(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyTeacherId !== null}
                onClick={() => handleDeleteTeacher(deleteTargetTeacher.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busyTeacherId === deleteTargetTeacher.id ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Mata Pelajaran */}
      {deleteTargetSubject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Mata Pelajaran"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && busySubjectId === null) {
              setDeleteTargetSubject(null);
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
                  <h3 className="font-display text-base font-bold text-slate-900">Hapus Mata Pelajaran?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Mata pelajaran akan dihapus dari daftar master dan penugasan guru terkait akan otomatis dibersihkan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busySubjectId !== null}
                onClick={() => setDeleteTargetSubject(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Tutup konfirmasi hapus mata pelajaran"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-semibold text-slate-900">{deleteTargetSubject.name}</div>
              <div className="text-slate-600 font-mono">Kode: {deleteTargetSubject.code}</div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={busySubjectId !== null}
                onClick={() => setDeleteTargetSubject(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busySubjectId !== null}
                onClick={() => handleDeleteSubject(deleteTargetSubject.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busySubjectId === deleteTargetSubject.id ? 'Menghapus...' : 'Ya, Hapus Mapel'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Kelas */}
      {deleteTargetClass && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Konfirmasi Hapus Kelas"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && busyClassId === null) {
              setDeleteTargetClass(null);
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
                  <h3 className="font-display text-base font-bold text-slate-900">Hapus Data Kelas?</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    Kelas akan dihapus dari daftar master sekolah dan tidak lagi tampil di filter siswa maupun pembuatan paket ujian.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyClassId !== null}
                onClick={() => setDeleteTargetClass(null)}
                className="text-slate-400 hover:text-slate-700 disabled:opacity-50 cursor-pointer shrink-0"
                aria-label="Tutup konfirmasi hapus kelas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
              <div className="font-semibold text-slate-900">Kelas {deleteTargetClass.name}</div>
              <div className="text-slate-600 tabular-nums">Tingkat {deleteTargetClass.grade_level}</div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                disabled={busyClassId !== null}
                onClick={() => setDeleteTargetClass(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyClassId !== null}
                onClick={() => handleDeleteClass(deleteTargetClass.id)}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-lg cursor-pointer"
              >
                {busyClassId === deleteTargetClass.id ? 'Menghapus...' : 'Ya, Hapus Kelas'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
