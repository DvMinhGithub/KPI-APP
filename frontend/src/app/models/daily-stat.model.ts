export interface DailyStat {
  /** Ngày thống kê, định dạng YYYY-MM-DD */
  date: string;

  // Lắp đặt PC theo giá trị đơn hàng
  pc_lt25: number;
  pc_25_50: number;
  pc_50_100: number;
  pc_100_200: number;
  pc_gt200: number;

  // Công việc / dịch vụ khác
  bh_nha_khach: number;
  bh_showroom: number;
  bao_duong: number;
  test_san_pham: number;
  dong_hang_shopee: number;
  bh_dung_han: number;
  danh_gia_google: number;

  /** Ghi chú riêng của ngày (không bắt buộc) */
  note: string;

  /** Tổng KPI (VNĐ) của ngày — luôn được tính tự động từ số lượng × hệ số */
  kpi_value: number;
}

/** Các cột số lượng công việc (không gồm date, note, kpi_value) */
export type DailyStatCountKey = Exclude<keyof DailyStat, 'date' | 'note' | 'kpi_value'>;

/**
 * Hệ số KPI của từng loại công việc, tính theo **nghìn đồng cho mỗi đơn vị**.
 * Ví dụ: Lắp PC <25tr có hệ số 28 → 28 × 1.000 = 28.000 đ mỗi lần lắp đặt.
 * Đổi hệ số tại đây là toàn bộ ứng dụng (nhập liệu, thống kê, seed) tự tính lại.
 */
export const KPI_COEFFICIENTS: Readonly<Record<DailyStatCountKey, number>> = {
  pc_lt25: 28,
  pc_25_50: 35,
  pc_50_100: 42,
  pc_100_200: 49,
  pc_gt200: 70,
  bh_nha_khach: 21,
  bh_showroom: 14,
  bao_duong: 10.5,
  test_san_pham: 2.1,
  dong_hang_shopee: 0.7,
  bh_dung_han: 7,
  danh_gia_google: 5,
};

/** 1 đơn vị hệ số = 1.000 đồng */
export const KPI_COEFFICIENT_UNIT_VND = 1000;

/** Giá trị KPI (VNĐ) của một đơn vị công việc */
export function kpiUnitValue(key: DailyStatCountKey): number {
  return Math.round(KPI_COEFFICIENTS[key] * KPI_COEFFICIENT_UNIT_VND);
}

/** Tính Tổng KPI (VNĐ) từ số lượng công việc: Σ (số lượng × hệ số × 1.000 đ) */
export function computeKpiValue(counts: Pick<DailyStat, DailyStatCountKey>): number {
  let total = 0;
  for (const key of [...PC_COUNT_KEYS, ...SERVICE_COUNT_KEYS]) {
    total += (Number(counts[key]) || 0) * kpiUnitValue(key);
  }
  return Math.round(total);
}

export interface MonthSummary {
  kpi: number;
  km: number;
  fee: number;
  ot: number;
  shopee: number;
  pc: number;
}

export type MonthStatsRow = DailyStat & {
  km: number;
  extra_fee: number;
  overtime_minutes: number;
};

export interface MonthStatsResponse {
  rows: MonthStatsRow[];
  summary: MonthSummary;
}

export const PC_COUNT_KEYS: readonly DailyStatCountKey[] = [
  'pc_lt25',
  'pc_25_50',
  'pc_50_100',
  'pc_100_200',
  'pc_gt200',
] as const;

export const SERVICE_COUNT_KEYS: readonly DailyStatCountKey[] = [
  'bh_nha_khach',
  'bh_showroom',
  'bao_duong',
  'test_san_pham',
  'dong_hang_shopee',
  'bh_dung_han',
  'danh_gia_google',
] as const;

/** Tạo một bản ghi KPI ngày rỗng (mọi số lượng = 0) */
export function createEmptyDailyStat(date: string): DailyStat {
  return {
    date,
    pc_lt25: 0,
    pc_25_50: 0,
    pc_50_100: 0,
    pc_100_200: 0,
    pc_gt200: 0,
    bh_nha_khach: 0,
    bh_showroom: 0,
    bao_duong: 0,
    test_san_pham: 0,
    dong_hang_shopee: 0,
    bh_dung_han: 0,
    danh_gia_google: 0,
    note: '',
    kpi_value: 0,
  };
}
