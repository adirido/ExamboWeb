-- Migration 005: Enkripsi reversibel kata sandi akun guru (khusus role TEACHER)
-- Memungkinkan Admin Sekolah melihat kata sandi akun guru (role TEACHER) via ikon mata di Master Data Sekolah.
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS password_encrypted TEXT NOT NULL DEFAULT '';
