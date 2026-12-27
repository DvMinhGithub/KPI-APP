import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  enumerateDates,
  formatDateVN,
  formatDayMonth,
  formatLongDate,
  formatMonthYear,
  isLastDayOfMonth,
  isSameMonth,
  isValidISODate,
  isWeekend,
  monthRange,
  parseISODate,
  shiftMonthRange,
  toISODate,
  weekdayLong,
  weekdayShort,
} from './date.utils';

describe('date.utils', () => {
  it('chấp nhận ngày hợp lệ và từ chối ngày không tồn tại', () => {
    expect(isValidISODate('2026-12-26')).toBe(true);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('26/12/2026')).toBe(false);
    expect(isValidISODate('')).toBe(false);
    expect(isValidISODate(null)).toBe(false);
    expect(parseISODate('2026-12-26')?.getDate()).toBe(26);
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('cộng/trừ ngày qua tháng, năm và năm nhuận', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDays('bad-date', 1)).toBe('bad-date');
  });

  it('liệt kê đủ các ngày trong khoảng, kể cả hai đầu', () => {
    const dates = enumerateDates('2026-12-29', '2027-01-02');
    expect(dates).toEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(enumerateDates('2026-12-10', '2026-12-01')).toEqual([]);
    expect(enumerateDates('bad', '2026-12-01')).toEqual([]);
    expect(enumerateDates('2026-12-01', '2026-12-31')).toHaveLength(31);
  });

  it('tính số ngày bao gồm hai đầu', () => {
    expect(daysBetween('2026-12-01', '2026-12-31')).toBe(31);
    expect(daysBetween('2026-12-31', '2026-12-31')).toBe(1);
    expect(daysBetween('bad', '2026-12-31')).toBe(0);
  });

  it('tạo khoảng tháng và chuyển tháng trước/sau', () => {
    expect(monthRange(new Date(2026, 11, 15))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(monthRange(new Date(2028, 1, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(shiftMonthRange('2026-12-15', 1)).toEqual({ from: '2027-01-01', to: '2027-01-31' });
    expect(shiftMonthRange('2027-01-15', -1)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('nhận diện tháng đầy đủ và ngày cuối tháng', () => {
    expect(isSameMonth('2026-12-01', '2026-12-31')).toBe(true);
    expect(isSameMonth('2026-12-01', '2026-12-30')).toBe(false);
    expect(isSameMonth('2026-12-02', '2026-12-31')).toBe(false);
    expect(isLastDayOfMonth('2026-12-31')).toBe(true);
    expect(isLastDayOfMonth('2026-12-30')).toBe(false);
  });

  it('định dạng ngày và thứ bằng tiếng Việt', () => {
    expect(formatDateVN('2026-12-26')).toBe('26/12/2026');
    expect(formatDayMonth('2026-12-26')).toBe('26/12');
    expect(formatLongDate('2026-12-26')).toBe('Thứ Bảy, 26/12/2026');
    expect(formatMonthYear('2026-12-01')).toBe('Tháng 12, 2026');
    expect(weekdayLong('2026-12-27')).toBe('Chủ nhật');
    expect(weekdayShort('2026-12-26')).toBe('T7');
    expect(isWeekend('2026-12-26')).toBe(true);
    expect(isWeekend('2026-12-27')).toBe(true);
    expect(isWeekend('2026-12-25')).toBe(false);
  });
});
