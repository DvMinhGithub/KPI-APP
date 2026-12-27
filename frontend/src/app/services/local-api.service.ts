import { Injectable } from '@angular/core';
import {
  computeKpiValue,
  createEmptyDailyStat,
  DailyStat,
  MonthStatsResponse,
  MonthStatsRow,
  PC_COUNT_KEYS,
  SERVICE_COUNT_KEYS,
} from '../models/daily-stat.model';
import { Overtime } from '../models/overtime.model';
import { NewTrip, Trip, TripChanges } from '../models/trip.model';
import { enumerateDates, isValidISODate } from '../utils/date.utils';
import { roundKm } from '../utils/format.utils';
import { ApiService } from './api.service';

export const STORAGE_KEYS = {
  trips: 'kpi.trips',
  overtimes: 'kpi.overtimes',
  dailyStats: 'kpi.daily_stats',
  seedVersion: 'kpi.seed.version',
} as const;

/**
 * Phiên bản dữ liệu mẫu. Khi tăng phiên bản, dữ liệu mẫu mới sẽ được áp dụng cho
 * các ngày được liệt kê theo từng phiên bản mà không cần người dùng xóa localStorage.
 */
export const SEED_VERSION = 3;

function datesOfMonthRange(fromDay: number, toDay: number): ReadonlySet<string> {
  return new Set(
    Array.from({ length: toDay - fromDay + 1 }, (_, index) =>
      `2026-12-${String(fromDay + index).padStart(2, '0')}`,
    ),
  );
}

/** Phiên bản 2: 01–15/12/2026 theo bảng tính gốc (ảnh chụp thứ nhất). */
const SEED_V2_UPDATED_DATES = datesOfMonthRange(1, 15);

/** Phiên bản 3: 16–31/12/2026 theo bảng tính gốc (ảnh chụp thứ hai). */
const SEED_V3_UPDATED_DATES = datesOfMonthRange(16, 31);

interface SeedData {
  trips?: Trip[];
  overtimes?: Overtime[];
  daily_stats?: DailyStat[];
}

/**
 * Tầng dữ liệu giai đoạn 1: đọc/ghi localStorage.
 * Lần đầu chạy (khi key chưa tồn tại) sẽ nạp dữ liệu mẫu từ assets/mock/seed.json.
 */
@Injectable()
export class LocalApiService implements ApiService {
  private readonly seedUrl = 'assets/mock/seed.json';
  private readyPromise: Promise<void> | null = null;

  // ───────────────────────── Chuyến đi ─────────────────────────

  async getTrips(date: string): Promise<Trip[]> {
    await this.ready();
    return this.readTrips()
      .filter((trip) => trip.date === date)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id)
      .map((trip) => ({ ...trip }));
  }

  async addTrip(trip: NewTrip): Promise<Trip> {
    await this.ready();
    if (!isValidISODate(trip.date)) {
      throw new Error('Ngày của chuyến đi không hợp lệ.');
    }

    const rawKm = Number(trip.km);
    if (!Number.isFinite(rawKm) || rawKm < 0) {
      throw new Error('Số km không hợp lệ.');
    }
    const km = roundKm(rawKm);
    const extraFee = Math.max(0, Math.round(Number(trip.extra_fee) || 0));

    const trips = this.readTrips();
    const nextId = trips.reduce((max, item) => Math.max(max, item.id), 0) + 1;
    const created: Trip = {
      id: nextId,
      date: trip.date,
      km,
      extra_fee: extraFee,
      note: trip.note?.trim() ?? '',
      created_at: new Date().toISOString(),
    };

    this.write(STORAGE_KEYS.trips, [...trips, created]);
    return { ...created };
  }

  async updateTrip(id: number, changes: TripChanges): Promise<Trip> {
    await this.ready();
    const rawKm = Number(changes.km);
    if (!Number.isFinite(rawKm) || rawKm < 0) {
      throw new Error('Số km không hợp lệ.');
    }
    const km = roundKm(rawKm);
    const extraFee = Math.max(0, Math.round(Number(changes.extra_fee) || 0));
    const note = changes.note?.trim() ?? '';

    const trips = this.readTrips();
    const index = trips.findIndex((trip) => trip.id === id);
    if (index < 0) {
      throw new Error('Không tìm thấy chuyến đi cần sửa.');
    }

    const updated: Trip = { ...trips[index], km, extra_fee: extraFee, note };
    const next = [...trips];
    next[index] = updated;
    this.write(STORAGE_KEYS.trips, next);
    return { ...updated };
  }

  async deleteTrip(id: number): Promise<void> {
    await this.ready();
    const trips = this.readTrips();
    const next = trips.filter((trip) => trip.id !== id);
    if (next.length !== trips.length) {
      this.write(STORAGE_KEYS.trips, next);
    }
  }

  // ───────────────────────── Tăng ca ─────────────────────────

  async getOvertime(date: string): Promise<Overtime | null> {
    await this.ready();
    const overtime = this.readOvertimes().find((item) => item.date === date);
    return overtime ? { ...overtime } : null;
  }

  async upsertOvertime(date: string, minutes: number): Promise<void> {
    await this.ready();
    if (!isValidISODate(date)) {
      throw new Error('Ngày tăng ca không hợp lệ.');
    }

    const safeMinutes = Math.min(1440, Math.max(0, Math.round(Number(minutes) || 0)));
    const overtimes = this.readOvertimes();
    const index = overtimes.findIndex((item) => item.date === date);

    if (index >= 0) {
      overtimes[index] = { ...overtimes[index], minutes: safeMinutes };
    } else {
      overtimes.push({ date, minutes: safeMinutes });
    }
    this.write(STORAGE_KEYS.overtimes, overtimes);
  }

  // ───────────────────────── KPI ngày ─────────────────────────

  async getDailyStat(date: string): Promise<DailyStat | null> {
    await this.ready();
    const stat = this.readDailyStats().find((item) => item.date === date);
    return stat ? this.normalizeStat(stat) : null;
  }

  async upsertDailyStat(stat: DailyStat): Promise<void> {
    await this.ready();
    if (!isValidISODate(stat.date)) {
      throw new Error('Ngày thống kê không hợp lệ.');
    }

    const normalized = this.normalizeStat(stat);
    const stats = this.readDailyStats();
    const index = stats.findIndex((item) => item.date === normalized.date);

    if (index >= 0) {
      stats[index] = normalized;
    } else {
      stats.push(normalized);
    }
    this.write(STORAGE_KEYS.dailyStats, stats);
  }

  // ───────────────────────── Tổng hợp ─────────────────────────

  async getMonthStats(from: string, to: string): Promise<MonthStatsResponse> {
    await this.ready();

    const dates = enumerateDates(from, to);
    const statsByDate = new Map(this.readDailyStats().map((stat) => [stat.date, stat] as const));
    const overtimeByDate = new Map(this.readOvertimes().map((item) => [item.date, item.minutes] as const));

    const tripTotals = new Map<string, { km: number; fee: number }>();
    const rangeStart = dates[0];
    const rangeEnd = dates[dates.length - 1];
    if (rangeStart && rangeEnd) {
      for (const trip of this.readTrips()) {
        if (trip.date < rangeStart || trip.date > rangeEnd) continue;
        const current = tripTotals.get(trip.date) ?? { km: 0, fee: 0 };
        current.km += Number(trip.km) || 0;
        current.fee += Number(trip.extra_fee) || 0;
        tripTotals.set(trip.date, current);
      }
    }

    const rows: MonthStatsRow[] = dates.map((date) => {
      const stat = statsByDate.get(date) ?? createEmptyDailyStat(date);
      const tripTotal = tripTotals.get(date);
      return {
        ...createEmptyDailyStat(date),
        ...stat,
        date,
        km: roundKm(tripTotal?.km ?? 0),
        extra_fee: Math.round(tripTotal?.fee ?? 0),
        overtime_minutes: Math.max(0, Math.round(overtimeByDate.get(date) ?? 0)),
      };
    });

    const emptySummary = { kpi: 0, km: 0, fee: 0, ot: 0, shopee: 0, pc: 0 };
    if (rows.length === 0) {
      return { rows, summary: emptySummary };
    }

    const summary = rows.reduce(
      (acc, row) => {
        acc.kpi += row.kpi_value;
        acc.km += row.km;
        acc.fee += row.extra_fee;
        acc.ot += row.overtime_minutes;
        acc.shopee += row.dong_hang_shopee;
        acc.pc += PC_COUNT_KEYS.reduce((sum, key) => sum + row[key], 0);
        return acc;
      },
      { ...emptySummary },
    );
    summary.km = roundKm(summary.km);

    return { rows, summary };
  }

  // ───────────────────────── Hạ tầng localStorage ─────────────────────────

  private ready(): Promise<void> {
    if (!this.readyPromise) {
      this.readyPromise = this.seedIfNeeded();
    }
    return this.readyPromise;
  }

  /**
   * Nạp seed.json cho những key chưa từng tồn tại. Key đã có (kể cả mảng rỗng) được giữ nguyên.
   * Nếu dữ liệu mẫu đã có phiên bản cũ hơn, tự áp dụng cập nhật cho các ngày trong ảnh bảng tính
   * (01–15/12 ở v2, 16–31/12 ở v3) mà vẫn giữ nguyên dữ liệu ngoài các ngày đó.
   */
  private async seedIfNeeded(): Promise<void> {
    if (!this.hasStorage()) return;

    const missing = {
      trips: localStorage.getItem(STORAGE_KEYS.trips) === null,
      overtimes: localStorage.getItem(STORAGE_KEYS.overtimes) === null,
      dailyStats: localStorage.getItem(STORAGE_KEYS.dailyStats) === null,
    };
    const storedVersion = this.readSeedVersion();
    if (!missing.trips && !missing.overtimes && !missing.dailyStats && storedVersion >= SEED_VERSION) return;

    let seed: SeedData = {};
    let seedLoaded = false;
    try {
      const response = await fetch(this.seedUrl, { cache: 'no-store' });
      if (response.ok) {
        seed = (await response.json()) as SeedData;
        seedLoaded = true;
      }
    } catch (error) {
      console.warn('[LocalApiService] Không tải được dữ liệu mẫu, bắt đầu với dữ liệu trống.', error);
    }

    // Chỉ ghi nếu key vẫn chưa có (tránh ghi đè nếu người dùng vừa thao tác).
    if (missing.trips && localStorage.getItem(STORAGE_KEYS.trips) === null) {
      this.write(STORAGE_KEYS.trips, this.validTrips(seed.trips));
    }
    if (missing.overtimes && localStorage.getItem(STORAGE_KEYS.overtimes) === null) {
      this.write(STORAGE_KEYS.overtimes, this.validOvertimes(seed.overtimes));
    }
    if (missing.dailyStats && localStorage.getItem(STORAGE_KEYS.dailyStats) === null) {
      this.write(STORAGE_KEYS.dailyStats, (seed.daily_stats ?? []).map((stat) => this.normalizeStat(stat)));
    }

    if (seedLoaded) {
      if (storedVersion < SEED_VERSION && !missing.dailyStats) {
        this.applySeedUpdates(seed.daily_stats ?? [], storedVersion);
      }
      this.write(STORAGE_KEYS.seedVersion, SEED_VERSION);
    }
  }

  private readSeedVersion(): number {
    if (!this.hasStorage()) return 0;
    const raw = Number(localStorage.getItem(STORAGE_KEYS.seedVersion));
    return Number.isFinite(raw) ? raw : 0;
  }

  /**
   * Nâng dữ liệu mẫu cũ lên phiên bản hiện tại: thay các bản ghi KPI của những ngày
   * thuộc phiên bản chưa áp dụng bằng số liệu mới trong seed.json (đủ mọi cột: PC, BH,
   * bảo dưỡng, test, Shopee, Google, ghi chú, …). Các ngày khác, chuyến đi và tăng ca giữ nguyên.
   */
  private applySeedUpdates(seedStats: DailyStat[], fromVersion: number): void {
    if (localStorage.getItem(STORAGE_KEYS.dailyStats) === null) return;

    const datesToUpdate = new Set<string>();
    if (fromVersion < 2) {
      for (const date of SEED_V2_UPDATED_DATES) datesToUpdate.add(date);
    }
    if (fromVersion < 3) {
      for (const date of SEED_V3_UPDATED_DATES) datesToUpdate.add(date);
    }
    if (datesToUpdate.size === 0) return;

    const byDate = new Map(this.readDailyStats().map((stat) => [stat.date, stat] as const));
    for (const raw of seedStats) {
      if (!raw || !datesToUpdate.has(raw.date)) continue;
      byDate.set(raw.date, this.normalizeStat(raw));
    }
    const merged = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    this.write(STORAGE_KEYS.dailyStats, merged);
  }

  private hasStorage(): boolean {
    return typeof localStorage !== 'undefined';
  }

  private readTrips(): Trip[] {
    return this.validTrips(this.read<unknown>(STORAGE_KEYS.trips, []));
  }

  private readOvertimes(): Overtime[] {
    return this.validOvertimes(this.read<unknown>(STORAGE_KEYS.overtimes, []));
  }

  private readDailyStats(): DailyStat[] {
    const raw = this.read<unknown>(STORAGE_KEYS.dailyStats, []);
    return Array.isArray(raw) ? raw.map((item) => this.normalizeStat(item as DailyStat)) : [];
  }

  private validTrips(raw: unknown): Trip[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Trip => !!item && isValidISODate((item as Trip).date))
      .map((item) => ({
        ...item,
        id: Number(item.id) || 0,
        km: roundKm(Number(item.km) || 0),
        extra_fee: Math.max(0, Math.round(Number(item.extra_fee) || 0)),
        note: typeof item.note === 'string' ? item.note : '',
      }));
  }

  private validOvertimes(raw: unknown): Overtime[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((item): item is Overtime => !!item && isValidISODate((item as Overtime).date))
      .map((item) => ({
        ...item,
        minutes: Math.min(1440, Math.max(0, Math.round(Number(item.minutes) || 0))),
      }));
  }

  private normalizeStat(stat: DailyStat): DailyStat {
    const empty = createEmptyDailyStat(isValidISODate(stat?.date) ? stat.date : '');
    const source = (stat ?? {}) as Partial<DailyStat>;
    const normalized: DailyStat = { ...empty };

    for (const key of [...PC_COUNT_KEYS, ...SERVICE_COUNT_KEYS]) {
      normalized[key] = Math.max(0, Math.round(Number(source[key]) || 0));
    }
    normalized.note = typeof source.note === 'string' ? source.note.trim() : '';
    // KPI luôn được tính lại từ số lượng × hệ số (bỏ qua kpi_value cũ trong dữ liệu đã lưu / seed).
    normalized.kpi_value = computeKpiValue(normalized);
    return normalized;
  }

  private read<T>(key: string, fallback: T): T {
    if (!this.hasStorage()) return fallback;
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw) as unknown;
      if (parsed === null || typeof parsed !== 'object') return fallback;
      return parsed as T;
    } catch (error) {
      console.warn(`[LocalApiService] Dữ liệu "${key}" bị lỗi, bỏ qua.`, error);
      return fallback;
    }
  }

  private write<T>(key: string, value: T): void {
    if (!this.hasStorage()) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(`[LocalApiService] Không ghi được "${key}".`, error);
      throw new Error('Không thể lưu dữ liệu vào trình duyệt. Bộ nhớ trình duyệt có thể đã đầy.');
    }
  }
}
