const numberFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });
const decimalFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const compactFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** 1250000 → "1.250.000" */
export function formatNumber(value: number | null | undefined): string {
  return numberFormatter.format(Number.isFinite(value) ? (value as number) : 0);
}

/** 26.9 → "26,9"; 26 → "26" */
export function formatDecimal(value: number | null | undefined): string {
  return decimalFormatter.format(Number.isFinite(value) ? (value as number) : 0);
}

/** 1250000 → "1.250.000 đ" */
export function formatVnd(value: number | null | undefined): string {
  return `${formatNumber(value)} đ`;
}

/**
 * Rút gọn số tiền cho thẻ tổng hợp:
 * 44.780.000 → "44,8 tr"; 1.250.000.000 → "1,3 tỷ"; 850.000 → "850.000"
 */
export function formatCompactVnd(value: number | null | undefined): string {
  const amount = Number.isFinite(value) ? (value as number) : 0;
  if (Math.abs(amount) >= 1_000_000_000) {
    return `${compactFormatter.format(amount / 1_000_000_000)} tỷ`;
  }
  if (Math.abs(amount) >= 1_000_000) {
    return `${compactFormatter.format(amount / 1_000_000)} tr`;
  }
  return formatNumber(amount);
}

/** 90 → "1g 30p"; 45 → "45p"; 120 → "2g" */
export function formatDuration(minutes: number | null | undefined): string {
  const total = Math.max(0, Math.round(Number.isFinite(minutes) ? (minutes as number) : 0));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (hours === 0) return `${rest}p`;
  if (rest === 0) return `${hours}g`;
  return `${hours}g ${rest}p`;
}

/** Chỉ giữ chữ số, tối đa 15 chữ số */
export function digitsOnly(value: string): string {
  return value.replace(/\D+/g, '').slice(0, 15);
}

/** "12.500.000" → 12500000 */
export function parseDigits(value: string): number {
  const digits = digitsOnly(value);
  return digits ? Number(digits) : 0;
}

/** Làm tròn 1 chữ số thập phân, tránh lỗi số thực kiểu 0.30000000000000004 */
export function roundKm(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 10) / 10;
}

/** "26,5" hoặc "26.5" → 26.5; trả về null nếu không hợp lệ */
export function parseKmInput(value: string): number | null {
  const normalized = value.trim().replace(',', '.');
  if (normalized === '') return null;
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

/** "12.500" → 12500 (dùng cho ô nhập tiền đã định dạng) */
export function parseVndInput(value: string): number {
  return parseDigits(value);
}
