-- Migration 007: Tambah kolom token_version pada tabel teachers
-- Mendukung fitur "Keluar dari Semua Perangkat" serta invalidasi token otomatis saat ganti/reset password, ubah role, atau hapus akun.
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
