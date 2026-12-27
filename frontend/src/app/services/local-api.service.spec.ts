import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeKpiValue,
  createEmptyDailyStat,
  DailyStat,
  kpiUnitValue,
} from '../models/daily-stat.model';
import { LocalApiService, STORAGE_KEYS } from './local-api.service';

function stat(date: string, patch: Partial<DailyStat> = {}): DailyStat {
  return { ...createEmptyDailyStat(date), ...patch };
}

function resetStorage(): void {
  localStorage.clear();
  localStorage.setItem(STORAGE_KEYS.trips, '[]');
  localStorage.setItem(STORAGE_KEYS.overtimes, '[]');
  localStorage.setItem(STORAGE_KEYS.dailyStats, '[]');
}

describe('LocalApiService', () => {
  let service: LocalApiService;

  beforeEach(() => {
    resetStorage();
    service = new LocalApiService();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('nạp seed cho các key còn thiếu và giữ nguyên key đã có', async () => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.trips, '[]');
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        trips: [{ id: 1, date: '2026-12-01', km: 5, extra_fee: 0, note: '', created_at: '2026-12-01T01:00:00.000Z' }],
        overtimes: [{ date: '2026-12-01', minutes: 30 }],
        daily_stats: [stat('2026-12-01', { kpi_value: 1000000, dong_hang_shopee: 2 })],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const fresh = new LocalApiService();
    expect(await fresh.getTrips('2026-12-01')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(await fresh.getOvertime('2026-12-01')).toEqual({ date: '2026-12-01', minutes: 30 });
    // kpi_value trong seed bị bỏ qua — luôn tính lại từ số lượng × hệ số (2 đơn Shopee × 700 đ).
    expect((await fresh.getDailyStat('2026-12-01'))?.kpi_value).toBe(1400);
    // Key trips đã tồn tại (mảng rỗng) nên KHÔNG bị ghi đè bởi seed.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.trips) ?? '[]')).toEqual([]);
  });

  it('thêm, sắp xếp, lọc theo ngày và xóa chuyến đi', async () => {
    const a = await service.addTrip({ date: '2026-12-26', km: 12.345, extra_fee: 5000, note: '  Chuyến A  ' });
    const b = await service.addTrip({ date: '2026-12-26', km: 3, extra_fee: 0, note: '' });
    await service.addTrip({ date: '2026-12-27', km: 7, extra_fee: 2000, note: '' });

    expect(a.id).toBe(1);
    expect(b.id).toBe(2);
    expect(a.km).toBe(12.3);
    expect(a.note).toBe('Chuyến A');

    const trips = await service.getTrips('2026-12-26');
    expect(trips.map((t) => t.id)).toEqual([1, 2]);

    await service.deleteTrip(1);
    expect((await service.getTrips('2026-12-26')).map((t) => t.id)).toEqual([2]);
    await service.deleteTrip(999);

    const third = await service.addTrip({ date: '2026-12-28', km: 1, extra_fee: 0, note: '' });
    expect(third.id).toBe(4);
  });

  it('cập nhật chuyến đi: giữ nguyên id/ngày, chuẩn hóa km/phụ phí/ghi chú', async () => {
    const created = await service.addTrip({ date: '2026-12-26', km: 12.345, extra_fee: 5000, note: '  Gốc  ' });
    const updated = await service.updateTrip(created.id, { km: 8.555, extra_fee: 1200.4, note: '  Đã sửa  ' });

    expect(updated).toMatchObject({
      id: created.id,
      date: '2026-12-26',
      km: 8.6,
      extra_fee: 1200,
      note: 'Đã sửa',
    });
    expect(updated.created_at).toBe(created.created_at);
    expect(await service.getTrips('2026-12-26')).toEqual([updated]);

    await expect(service.updateTrip(created.id, { km: -1, extra_fee: 0, note: '' })).rejects.toThrow(/km/);
    await expect(service.updateTrip(created.id, { km: Number.NaN, extra_fee: 0, note: '' })).rejects.toThrow(/km/);
    await expect(service.updateTrip(999, { km: 1, extra_fee: 0, note: '' })).rejects.toThrow(/Không tìm thấy/);
    await expect(
      service.updateTrip(created.id, { km: 0, extra_fee: 0, note: 'vẫn cho lưu vì là dữ liệu đã có' }),
    ).resolves.toMatchObject({ km: 0, extra_fee: 0 });
  });

  it('từ chối chuyến đi có ngày hoặc số km không hợp lệ', async () => {
    await expect(service.addTrip({ date: '26/12/2026', km: 1, extra_fee: 0, note: '' })).rejects.toThrow(/Ngày/);
    await expect(service.addTrip({ date: '2026-12-26', km: Number.NaN, extra_fee: 0, note: '' })).rejects.toThrow(/km/);
  });

  it('lưu tăng ca mỗi ngày một lần (upsert) và giới hạn 0–1440 phút', async () => {
    expect(await service.getOvertime('2026-12-26')).toBeNull();
    await service.upsertOvertime('2026-12-26', 60);
    await service.upsertOvertime('2026-12-26', 2000);
    await service.upsertOvertime('2026-12-27', -10);

    expect(await service.getOvertime('2026-12-26')).toEqual({ date: '2026-12-26', minutes: 1440 });
    expect(await service.getOvertime('2026-12-27')).toEqual({ date: '2026-12-27', minutes: 0 });
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.overtimes) ?? '[]')).toHaveLength(2);
    await expect(service.upsertOvertime('bad', 10)).rejects.toThrow(/Ngày/);
  });

  it('lưu KPI ngày (upsert) và chuẩn hóa dữ liệu', async () => {
    expect(await service.getDailyStat('2026-12-26')).toBeNull();
    await service.upsertDailyStat(stat('2026-12-26', { kpi_value: 1270000, pc_lt25: 2, dong_hang_shopee: 8 }));
    await service.upsertDailyStat(
      stat('2026-12-26', {
        kpi_value: 1500000,
        pc_lt25: 3,
        dong_hang_shopee: 9,
        bh_showroom: -4,
        note: '  Ghi chú riêng của ngày  ',
      }),
    );

    const saved = await service.getDailyStat('2026-12-26');
    // 3 × 28.000 + 9 × 700 = 90.300 (kpi_value truyền vào bị bỏ qua)
    expect(saved?.kpi_value).toBe(90300);
    expect(saved?.pc_lt25).toBe(3);
    expect(saved?.dong_hang_shopee).toBe(9);
    expect(saved?.bh_showroom).toBe(0);
    expect(saved?.note).toBe('Ghi chú riêng của ngày');
    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.dailyStats) ?? '[]')).toHaveLength(1);

    // Dữ liệu hỏng trong localStorage không làm sập ứng dụng.
    localStorage.setItem(STORAGE_KEYS.dailyStats, '{broken');
    expect(await service.getDailyStat('2026-12-26')).toBeNull();
  });

  it('tổng hợp tháng: điền đủ ngày, cộng đúng KM/phụ phí/tăng ca và không nhân đôi tăng ca', async () => {
    await service.addTrip({ date: '2026-12-01', km: 10.2, extra_fee: 5000, note: '' });
    await service.addTrip({ date: '2026-12-01', km: 5.3, extra_fee: 1000, note: '' });
    await service.addTrip({ date: '2026-12-03', km: 7, extra_fee: 0, note: '' });
    await service.addTrip({ date: '2027-01-01', km: 99, extra_fee: 99, note: '' });
    await service.upsertOvertime('2026-12-01', 90);
    await service.upsertOvertime('2026-12-01', 120);
    await service.upsertDailyStat(
      stat('2026-12-01', {
        kpi_value: 2000000,
        pc_lt25: 1,
        pc_gt200: 2,
        dong_hang_shopee: 9,
        bh_showroom: 1,
      }),
    );
    await service.upsertDailyStat(stat('2026-12-02', { kpi_value: 500000, pc_25_50: 1, dong_hang_shopee: 3 }));

    const response = await service.getMonthStats('2026-12-01', '2026-12-03');

    expect(response.rows.map((r) => r.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(response.rows[0]).toMatchObject({
      // 1 × 28.000 + 2 × 70.000 + 9 × 700 + 1 × 14.000 = 188.300
      kpi_value: 188300,
      km: 15.5,
      extra_fee: 6000,
      overtime_minutes: 120,
      pc_lt25: 1,
      pc_gt200: 2,
      dong_hang_shopee: 9,
      bh_showroom: 1,
    });
    // 03/12 chỉ có chuyến đi, không có KPI/tăng ca.
    expect(response.rows[2]).toMatchObject({ kpi_value: 0, km: 7, extra_fee: 0, overtime_minutes: 0 });
    // 02/12 không có chuyến đi nhưng vẫn có dòng KPI: 1 × 35.000 + 3 × 700 = 37.100.
    expect(response.rows[1]).toMatchObject({ kpi_value: 37100, km: 0, extra_fee: 0, overtime_minutes: 0 });

    expect(response.summary).toEqual({
      kpi: 225400,
      km: 22.5,
      fee: 6000,
      ot: 120,
      shopee: 12,
      pc: 4,
    });
  });

  it('tự động tính KPI từ hệ số (nghìn đồng) và bỏ qua kpi_value đã lưu', async () => {
    // Hệ số: PC 28/35/42/49/70; BH nhà khách 21; showroom 14; bảo dưỡng 10,5; test 2,1; Shopee 0,7; đúng hạn 7; Google 5.
    expect(kpiUnitValue('pc_lt25')).toBe(28000);
    expect(kpiUnitValue('bao_duong')).toBe(10500);
    expect(kpiUnitValue('test_san_pham')).toBe(2100);
    expect(kpiUnitValue('dong_hang_shopee')).toBe(700);

    const counts = {
      ...createEmptyDailyStat('2026-12-26'),
      pc_lt25: 2,
      bao_duong: 1,
      test_san_pham: 2,
      dong_hang_shopee: 10,
      danh_gia_google: 1,
    };
    // 2×28.000 + 10.500 + 2×2.100 + 10×700 + 5.000 = 82.700
    expect(computeKpiValue(counts)).toBe(82700);

    // Dữ liệu cũ đã lưu với kpi_value sai lệch được tính lại khi đọc; thiếu note → chuỗi rỗng.
    localStorage.setItem(
      STORAGE_KEYS.dailyStats,
      JSON.stringify([{ date: '2026-12-26', pc_lt25: 1, bh_nha_khach: 2, kpi_value: 999999 }]),
    );
    const legacy = await service.getDailyStat('2026-12-26');
    expect(legacy?.kpi_value).toBe(70000);
    expect(legacy?.note).toBe('');

    // Khi ghi cũng bỏ qua kpi_value do client gửi lên.
    await service.upsertDailyStat({ ...createEmptyDailyStat('2026-12-27'), pc_gt200: 1, kpi_value: 5 });
    expect((await service.getDailyStat('2026-12-27'))?.kpi_value).toBe(70000);
    const month = await service.getMonthStats('2026-12-26', '2026-12-27');
    expect(month.summary.kpi).toBe(140000);
  });

  it('tự cập nhật các ngày theo seed mới (v2: 01–15, v3: 16–31) cho localStorage cũ, giữ dữ liệu ngoài phạm vi', async () => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.trips, '[]');
    localStorage.setItem(STORAGE_KEYS.overtimes, '[]');
    localStorage.setItem(
      STORAGE_KEYS.dailyStats,
      JSON.stringify([
        // Bản ghi cũ (seed trước khi cập nhật ảnh) — phải được thay bằng số liệu mới.
        {
          date: '2026-12-01',
          pc_lt25: 1,
          pc_25_50: 1,
          bh_nha_khach: 2,
          bh_showroom: 2,
          bao_duong: 1,
          test_san_pham: 2,
          dong_hang_shopee: 9,
          bh_dung_han: 2,
          danh_gia_google: 1,
          kpi_value: 2050000,
        },
        // 16/12 và 20/12 cũng là dữ liệu mẫu cũ, phải lấy theo seed v3 (20/12 = 0).
        { date: '2026-12-16', pc_50_100: 1, bh_showroom: 1, kpi_value: 56000 },
        { date: '2026-12-20', pc_lt25: 3, kpi_value: 84000 },
        // Ngày ngoài phạm vi cập nhật — phải được giữ nguyên.
        { date: '2027-01-05', pc_lt25: 3, note: 'Người dùng tự nhập', kpi_value: 84000 },
      ]),
    );

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        trips: [],
        overtimes: [],
        daily_stats: [
          {
            date: '2026-12-01',
            pc_25_50: 1,
            pc_lt25: 0,
            kpi_value: 0,
          },
          {
            date: '2026-12-13',
            pc_lt25: 1,
            pc_50_100: 1,
            test_san_pham: 15,
            dong_hang_shopee: 45,
            kpi_value: 0,
          },
          {
            date: '2026-12-16',
            pc_lt25: 1,
            pc_25_50: 1,
            dong_hang_shopee: 9,
            danh_gia_google: 1,
            note: 'Ghi chú 16/12',
            kpi_value: 0,
          },
          { date: '2026-12-20', kpi_value: 0 },
          { date: '2026-12-24', pc_lt25: 2, pc_25_50: 1, kpi_value: 0 },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const migrated = new LocalApiService();
    const dec1 = await migrated.getDailyStat('2026-12-01');
    expect(dec1).toMatchObject({
      pc_lt25: 0,
      pc_25_50: 1,
      bh_nha_khach: 0,
      bh_showroom: 0,
      bao_duong: 0,
      test_san_pham: 0,
      dong_hang_shopee: 0,
      kpi_value: 35000,
    });
    // Ngày Chủ nhật 13/12 được bổ sung từ seed mới.
    expect((await migrated.getDailyStat('2026-12-13'))?.kpi_value).toBe(133000);
    // 16/12 lấy số liệu + ghi chú mới: 28.000 + 35.000 + 6.300 + 5.000 = 74.300.
    expect(await migrated.getDailyStat('2026-12-16')).toMatchObject({
      pc_lt25: 1,
      pc_25_50: 1,
      pc_50_100: 0,
      bh_showroom: 0,
      dong_hang_shopee: 9,
      danh_gia_google: 1,
      note: 'Ghi chú 16/12',
      kpi_value: 74300,
    });
    // 20/12 theo ảnh chụp là 0; 24/12 = 2 × 28.000 + 35.000 = 91.000.
    expect((await migrated.getDailyStat('2026-12-20'))?.kpi_value).toBe(0);
    expect((await migrated.getDailyStat('2026-12-24'))?.kpi_value).toBe(91000);
    // Ngày ngoài phạm vi cập nhật được giữ nguyên.
    expect(await migrated.getDailyStat('2027-01-05')).toMatchObject({
      pc_lt25: 3,
      note: 'Người dùng tự nhập',
      kpi_value: 84000,
    });

    // Sau khi đã ở phiên bản mới, sửa ngày 01/12 sẽ không bị seed ghi đè khi tải lại.
    await migrated.upsertDailyStat({ ...createEmptyDailyStat('2026-12-01'), pc_gt200: 1 });
    const reloaded = new LocalApiService();
    expect((await reloaded.getDailyStat('2026-12-01'))?.kpi_value).toBe(70000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(STORAGE_KEYS.seedVersion)).toBe('3');
  });

  it('nâng cấp từ seed v2 lên v3 chỉ cập nhật 16–31/12, không ghi đè 01–15/12 người dùng đã sửa', async () => {
    localStorage.clear();
    localStorage.setItem(STORAGE_KEYS.trips, '[]');
    localStorage.setItem(STORAGE_KEYS.overtimes, '[]');
    localStorage.setItem(STORAGE_KEYS.seedVersion, '2');
    localStorage.setItem(
      STORAGE_KEYS.dailyStats,
      JSON.stringify([
        { date: '2026-12-01', pc_gt200: 1, note: 'Đã sửa sau v2', kpi_value: 70000 },
        { date: '2026-12-16', pc_50_100: 1, kpi_value: 42000 },
        { date: '2026-12-25', pc_lt25: 1, kpi_value: 28000 },
      ]),
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          trips: [],
          overtimes: [],
          daily_stats: [
            { date: '2026-12-01', pc_25_50: 1, kpi_value: 0 },
            {
              date: '2026-12-16',
              pc_lt25: 1,
              pc_25_50: 1,
              dong_hang_shopee: 9,
              danh_gia_google: 1,
              kpi_value: 0,
            },
            { date: '2026-12-25', kpi_value: 0 },
          ],
        }),
      }),
    );

    const upgraded = new LocalApiService();
    // 01/12 giữ nguyên chỉnh sửa sau v2.
    expect(await upgraded.getDailyStat('2026-12-01')).toMatchObject({
      pc_gt200: 1,
      note: 'Đã sửa sau v2',
      kpi_value: 70000,
    });
    // 16/12 đổi sang số liệu v3; 25/12 về 0.
    expect((await upgraded.getDailyStat('2026-12-16'))?.kpi_value).toBe(74300);
    expect((await upgraded.getDailyStat('2026-12-25'))?.kpi_value).toBe(0);
    expect(localStorage.getItem(STORAGE_KEYS.seedVersion)).toBe('3');
  });

  it('trả về rỗng khi khoảng ngày không hợp lệ', async () => {
    const response = await service.getMonthStats('2026-12-10', '2026-12-01');
    expect(response.rows).toEqual([]);
    expect(response.summary).toEqual({ kpi: 0, km: 0, fee: 0, ot: 0, shopee: 0, pc: 0 });
  });

  it('báo lỗi thân thiện khi không ghi được localStorage', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(service.upsertOvertime('2026-12-26', 30)).rejects.toThrow(/Không thể lưu dữ liệu/);
    spy.mockRestore();
    vi.restoreAllMocks();
  });
});
