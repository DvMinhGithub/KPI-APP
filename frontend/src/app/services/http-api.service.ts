import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { DailyStat, MonthStatsResponse } from '../models/daily-stat.model';
import { Overtime } from '../models/overtime.model';
import { NewTrip, Trip, TripChanges } from '../models/trip.model';
import { ApiService } from './api.service';

/**
 * Tầng dữ liệu giai đoạn 2: gọi backend Node + Express + SQLite.
 *
 * Chưa được dùng ở giai đoạn 1. Khi backend sẵn sàng, chỉ cần đổi provider
 * trong app.config.ts từ LocalApiService sang HttpApiService.
 *
 * Endpoint backend cần cung cấp:
 *   GET    /api/trips?date=YYYY-MM-DD        → Trip[]
 *   POST   /api/trips                        ← NewTrip, → Trip
 *   PUT    /api/trips/:id                    ← TripChanges, → Trip
 *   DELETE /api/trips/:id                    → 204
 *   GET    /api/overtimes?date=YYYY-MM-DD    → Overtime | null
 *   PUT    /api/overtimes                    ← { date, minutes } → 204
 *   GET    /api/daily-stats?date=YYYY-MM-DD  → DailyStat | null
 *   PUT    /api/daily-stats                  ← DailyStat → 204
 *   GET    /api/stats/month?from=&to=        → MonthStatsResponse
 */
@Injectable()
export class HttpApiService implements ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api';

  getTrips(date: string): Promise<Trip[]> {
    return firstValueFrom(
      this.http.get<Trip[]>(`${this.baseUrl}/trips`, { params: new HttpParams().set('date', date) }),
    );
  }

  addTrip(trip: NewTrip): Promise<Trip> {
    return firstValueFrom(this.http.post<Trip>(`${this.baseUrl}/trips`, trip));
  }

  updateTrip(id: number, changes: TripChanges): Promise<Trip> {
    return firstValueFrom(this.http.put<Trip>(`${this.baseUrl}/trips/${encodeURIComponent(id)}`, changes));
  }

  deleteTrip(id: number): Promise<void> {
    return firstValueFrom(this.http.delete<void>(`${this.baseUrl}/trips/${encodeURIComponent(id)}`));
  }

  getOvertime(date: string): Promise<Overtime | null> {
    return firstValueFrom(
      this.http.get<Overtime | null>(`${this.baseUrl}/overtimes`, {
        params: new HttpParams().set('date', date),
      }),
    );
  }

  upsertOvertime(date: string, minutes: number): Promise<void> {
    return firstValueFrom(
      this.http.put<void>(`${this.baseUrl}/overtimes`, { date, minutes }),
    );
  }

  getDailyStat(date: string): Promise<DailyStat | null> {
    return firstValueFrom(
      this.http.get<DailyStat | null>(`${this.baseUrl}/daily-stats`, {
        params: new HttpParams().set('date', date),
      }),
    );
  }

  upsertDailyStat(stat: DailyStat): Promise<void> {
    return firstValueFrom(this.http.put<void>(`${this.baseUrl}/daily-stats`, stat));
  }

  getMonthStats(from: string, to: string): Promise<MonthStatsResponse> {
    return firstValueFrom(
      this.http.get<MonthStatsResponse>(`${this.baseUrl}/stats/month`, {
        params: new HttpParams().set('from', from).set('to', to),
      }),
    );
  }
}
