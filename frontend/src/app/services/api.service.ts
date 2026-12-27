import { InjectionToken } from '@angular/core';
import { DailyStat, MonthStatsResponse } from '../models/daily-stat.model';
import { Overtime } from '../models/overtime.model';
import { NewTrip, Trip, TripChanges } from '../models/trip.model';

/**
 * Hợp đồng dữ liệu giữa UI và tầng lưu trữ.
 *
 * Component chỉ được inject API_SERVICE và gọi các hàm dưới đây —
 * không bao giờ đọc trực tiếp localStorage hay gọi HttpClient.
 */
export interface ApiService {
  // Chuyến đi
  getTrips(date: string): Promise<Trip[]>;
  addTrip(trip: NewTrip): Promise<Trip>;
  updateTrip(id: number, changes: TripChanges): Promise<Trip>;
  deleteTrip(id: number): Promise<void>;

  // Tăng ca
  getOvertime(date: string): Promise<Overtime | null>;
  upsertOvertime(date: string, minutes: number): Promise<void>;

  // KPI ngày
  getDailyStat(date: string): Promise<DailyStat | null>;
  upsertDailyStat(stat: DailyStat): Promise<void>;

  // Tổng hợp tháng / khoảng ngày
  getMonthStats(from: string, to: string): Promise<MonthStatsResponse>;
}

export const API_SERVICE = new InjectionToken<ApiService>('API_SERVICE');
