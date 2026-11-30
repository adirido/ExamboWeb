-- Migration 006: Reset kata sandi default akun guru (khusus role TEACHER) menjadi 123456
-- Hanya memperbarui kolom kata sandi tanpa mengubah id/nip/nama/role sehingga seluruh paket ujian, soal, penugasan, dan nilai tetap utuh.
ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS password_encrypted TEXT NOT NULL DEFAULT '';

UPDATE public.teachers
SET
  password_hash = 'a18e47fdcbb06e52bba4d614ab84c498:dd02ae0cae08e5c6bb66baf4edeb8c45be5b99a210496a2d97e5cb7af595767c133701716579b97296416df392a7d22f9aba1afd655ba69b1481c5b3bbffb3cf',
  password_encrypted = ''
WHERE role = 'TEACHER';
