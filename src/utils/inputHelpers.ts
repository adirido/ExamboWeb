import type React from 'react';

/**
 * Mengubah nilai input menjadi huruf besar semua secara real-time di onChange React
 * sambil menjaga posisi kursor (selectionStart / selectionEnd) via requestAnimationFrame
 * agar kursor tidak melompat ke akhir teks saat mengedit di tengah teks.
 */
export function handleUppercaseChange(
  e: React.ChangeEvent<HTMLInputElement>,
  setter: (value: string) => void
): void {
  const input = e.target;
  const start = input.selectionStart;
  const end = input.selectionEnd;
  const upperValue = input.value.toUpperCase();

  setter(upperValue);

  if (start !== null && end !== null) {
    const nextStart = Math.min(start, upperValue.length);
    const nextEnd = Math.min(end, upperValue.length);
    requestAnimationFrame(() => {
      if (document.activeElement === input) {
        try {
          input.setSelectionRange(nextStart, nextEnd);
        } catch {
          // Abaikan bila input tidak mendukung selection range
        }
      }
    });
  }
}
