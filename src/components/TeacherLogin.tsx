import React, { useState } from 'react';
import { ShieldCheck, Lock, UserCheck, ArrowRight, Smartphone, Eye, EyeOff } from 'lucide-react';
import { teacherApi } from '../api';
import type { TeacherProfile } from '../types';

interface TeacherLoginProps {
  notice?: string | null;
  onSuccess: (token: string, teacher: TeacherProfile) => void;
  onOpenStudentPortal: () => void;
}

export const TeacherLogin: React.FC<TeacherLoginProps> = ({
  notice,
  onSuccess,
  onOpenStudentPortal,
}) => {
  const [nip, setNip] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await teacherApi.login(nip, password);
      onSuccess(res.token, res.teacher);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke sistem.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 sm:gap-8 shrink-0">
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <ShieldCheck className="w-5 h-5 text-blue-700" aria-hidden="true" />
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900">
            ExamFlow Pro
          </span>
        </div>

        <div className="hidden md:flex items-center text-xs font-medium text-slate-500">
          Portal Guru &amp; Pengawas Ujian
        </div>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenStudentPortal}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Portal Siswa</span>
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-5 lg:py-4">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          {/* Institutional Summary (second on mobile/tablet, left on desktop) */}
          <div className="order-2 lg:order-1 lg:col-span-6 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div>
              <p className="text-xs font-medium text-blue-700 mb-2">
                Sistem Asesmen Terpadu · Integrasi Android Exambro
              </p>
              <h1 className="font-display text-xl lg:text-2xl font-bold text-slate-900 tracking-tight mb-3 leading-snug" style={{ textWrap: 'balance' }}>
                Kendali Penuh Ujian Sekolah, Token Dinamis, dan Pengawasan Real-Time
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-5">
                Kelola beberapa mata pelajaran dan kelas dalam satu dashboard. Aktifkan paket ujian dengan QR Code terenkripsi, rotasi token instan, soal acak konsisten per siswa, dan buka kunci pelanggaran secara langsung.
              </p>

              <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs sm:text-sm">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-4">
                  <span className="font-medium text-slate-800">Multi-Mapel &amp; Multi-Kelas</span>
                  <span className="text-xs text-slate-500 sm:text-right">Dikelola terpusat lewat Master Data</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-4">
                  <span className="font-medium text-slate-800">Keamanan PIN &amp; QR</span>
                  <span className="text-xs text-slate-500 sm:text-right">Hash scrypt · AES-256-GCM</span>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-0.5 sm:gap-4">
                  <span className="font-medium text-slate-800">Live Proctoring</span>
                  <span className="text-xs text-slate-500 sm:text-right">Monitoring &amp; Kontrol Sesi Langsung</span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-700 mb-1">Akses Resmi Pengawas &amp; Guru</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Masuk menggunakan NIP, NIY, atau ID akun dari operator sekolah. Segera perbarui kata sandi melalui menu <span className="font-semibold text-slate-700">Ubah Kata Sandi</span> di dashboard setelah login pertama.
              </p>
            </div>
          </div>

          {/* Sign-in Form (first on mobile/tablet, right on desktop) */}
          <div className="order-1 lg:order-2 lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-center">
            <h2 className="font-display text-lg lg:text-xl font-bold text-slate-900 mb-1">Masuk Dashboard Guru</h2>
            <p className="text-xs sm:text-sm text-slate-500 mb-4">
              Gunakan NIP atau ID akun terdaftar untuk mengelola paket ujian dan memantau sesi siswa.
            </p>

            {notice && !error && (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs font-medium text-amber-800">
                {notice}
              </div>
            )}

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} autoComplete="off" className="space-y-3.5">
              <div>
                <label htmlFor="teacher-nip-code" className="block text-xs font-semibold text-slate-700 mb-1">
                  NIP / ID Login
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="teacher-nip-code"
                    name="teacher_nip_code"
                    type="text"
                    required
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    placeholder="Contoh: 252500 atau NIP / admin"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="teacher-passcode" className="block text-xs font-semibold text-slate-700 mb-1">
                  Kata Sandi
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="teacher-passcode"
                    name="teacher_passcode"
                    type="text"
                    required
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onCopy={(e) => {
                      if (!showPassword) e.preventDefault();
                    }}
                    onCut={(e) => {
                      if (!showPassword) e.preventDefault();
                    }}
                    className={`w-full pl-10 pr-10 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 ${
                      showPassword ? '' : 'password-mask'
                    }`}
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 absolute right-2 top-1/2 -translate-y-1/2 rounded-md transition-colors cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                    title={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? 'Memverifikasi...' : 'Masuk ke Dashboard'}
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="mt-4 pt-3.5 border-t border-slate-100 text-xs text-slate-500">
              Hubungi Admin Penanggung Jawab Ujian apabila Anda belum memiliki kredensial akses atau lupa kata sandi.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
