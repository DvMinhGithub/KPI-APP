import { describe, expect, it } from 'vitest';
import {
  digitsOnly,
  formatCompactVnd,
  formatDecimal,
  formatDuration,
  formatNumber,
  formatVnd,
  parseDigits,
  parseKmInput,
  parseVndInput,
  roundKm,
} from './format.utils';

describe('format.utils', () => {
  it('định dạng số theo kiểu Việt Nam', () => {
    expect(formatNumber(1250000)).toBe('1.250.000');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(Number.NaN)).toBe('0');
    expect(formatDecimal(26.9)).toBe('26,9');
    expect(formatDecimal(26)).toBe('26');
    expect(formatVnd(44780000)).toBe('44.780.000 đ');
  });

  it('rút gọn tiền cho thẻ tổng hợp', () => {
    expect(formatCompactVnd(44780000)).toBe('44,8 tr');
    expect(formatCompactVnd(1250000000)).toBe('1,3 tỷ');
    expect(formatCompactVnd(850000)).toBe('850.000');
    expect(formatCompactVnd(0)).toBe('0');
  });

  it('đổi phút tăng ca thành giờ/phút', () => {
    expect(formatDuration(45)).toBe('45p');
    expect(formatDuration(90)).toBe('1g 30p');
    expect(formatDuration(120)).toBe('2g');
    expect(formatDuration(-5)).toBe('0p');
  });

  it('lọc chữ số và parse tiền', () => {
    expect(digitsOnly('1.234.567đ')).toBe('1234567');
    expect(digitsOnly('abc')).toBe('');
    expect(parseDigits('12.500')).toBe(12500);
    expect(parseVndInput('')).toBe(0);
  });

  it('parse số km linh hoạt dấu thập phân', () => {
    expect(parseKmInput('12,5')).toBe(12.5);
    expect(parseKmInput('12.5')).toBe(12.5);
    expect(parseKmInput('')).toBeNull();
    expect(parseKmInput('abc')).toBeNull();
    expect(roundKm(0.1 + 0.2)).toBe(0.3);
    expect(roundKm(12.345)).toBe(12.3);
  });
});
