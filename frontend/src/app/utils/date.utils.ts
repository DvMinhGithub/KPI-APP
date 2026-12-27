const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Chuyển Date (giờ địa phương) → chuỗi YYYY-MM-DD */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Chuỗi YYYY-MM-DD → Date (00:00 giờ địa phương), hoặc null nếu không hợp lệ */
export function parseISODate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = ISO_DATE_RE.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidISODate(value: string | null | undefined): value is string {
  return parseISODate(value) !== null;
}

export function todayISO(): string {
  return toISODate(new Date());
}

/** Cộng/trừ số ngày vào một ngày YYYY-MM-DD */
export function addDays(iso: string, amount: number): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + amount);
  return toISODate(date);
}

/** Danh sách tất cả các ngày từ `from` đến `to` (bao gồm hai đầu) */
export function enumerateDates(from: string, to: string, maxDays = 3700): string[] {
  const start = parseISODate(from);
  const end = parseISODate(to);
  if (!start || !end || start.getTime() > end.getTime()) return [];

  const dates: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  while (cursor.getTime() <= end.getTime() && dates.length < maxDays) {
    dates.push(toISODate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

export function daysBetween(from: string, to: string): number {
  const start = parseISODate(from);
  const end = parseISODate(to);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1;
}

/** Khoảng ngày của tháng chứa `reference` */
export function monthRange(reference: Date = new Date()): { from: string; to: string } {
  const first = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const last = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);
  return { from: toISODate(first), to: toISODate(last) };
}

/** Khoảng ngày của tháng trước / sau tháng chứa `iso` */
export function shiftMonthRange(iso: string, delta: number): { from: string; to: string } {
  const date = parseISODate(iso) ?? new Date();
  return monthRange(new Date(date.getFullYear(), date.getMonth() + delta, 1));
}

export function isFirstDayOfMonth(iso: string): boolean {
  return iso.endsWith('-01');
}

export function isLastDayOfMonth(iso: string): boolean {
  const date = parseISODate(iso);
  if (!date) return false;
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return next.getDate() === 1;
}

export function isSameMonth(from: string, to: string): boolean {
  return from.slice(0, 7) === to.slice(0, 7) && isFirstDayOfMonth(from) && isLastDayOfMonth(to);
}

/** 0 = Chủ nhật, 1 = Thứ Hai, … 6 = Thứ Bảy */
export function dayOfWeek(iso: string): number {
  return parseISODate(iso)?.getDay() ?? 0;
}

export function isWeekend(iso: string): boolean {
  const day = dayOfWeek(iso);
  return day === 0 || day === 6;
}

const WEEKDAY_LONG = [
  'Chủ nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

export function weekdayLong(iso: string): string {
  return WEEKDAY_LONG[dayOfWeek(iso)];
}

export function weekdayShort(iso: string): string {
  return WEEKDAY_SHORT[dayOfWeek(iso)];
}

/** "26/12/2026" */
export function formatDateVN(iso: string): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${date.getFullYear()}`;
}

/** "26/12" */
export function formatDayMonth(iso: string): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

/** "Thứ Bảy, 26/12/2026" */
export function formatLongDate(iso: string): string {
  return `${weekdayLong(iso)}, ${formatDateVN(iso)}`;
}

/** "Tháng 12, 2026" */
export function formatMonthYear(iso: string): string {
  const date = parseISODate(iso);
  if (!date) return iso;
  return `Tháng ${date.getMonth() + 1}, ${date.getFullYear()}`;
}

/** "14:05" theo giờ địa phương */
export function formatTime(isoDateTime: string): string {
  const date = new Date(isoDateTime);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}
