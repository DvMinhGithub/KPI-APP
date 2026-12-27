import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent, IconName } from '../../shared/icon/icon.component';
import { API_SERVICE } from '../../services/api.service';
import { ToastService } from '../../services/toast.service';
import {
  createEmptyDailyStat,
  DailyStatCountKey,
  MonthStatsResponse,
  MonthStatsRow,
  PC_COUNT_KEYS,
  SERVICE_COUNT_KEYS,
} from '../../models/daily-stat.model';
import {
  addDays,
  daysBetween,
  formatDateVN,
  formatDayMonth,
  formatMonthYear,
  isSameMonth,
  isValidISODate,
  isWeekend,
  monthRange,
  shiftMonthRange,
  todayISO,
  weekdayLong,
  weekdayShort,
} from '../../utils/date.utils';
import {
  formatCompactVnd,
  formatDecimal,
  formatDuration,
  formatNumber,
  formatVnd,
} from '../../utils/format.utils';

interface ColumnDef {
  key: DailyStatCountKey;
  label: string;
  hint: string;
}

interface SummaryCard {
  label: string;
  value: string;
  unit: string;
  icon: IconName;
  tone: 'km' | 'fee' | 'ot' | 'shopee' | 'pc';
  iconClass: string;
  foot: string;
}

const MAX_RANGE_DAYS = 366;

@Component({
  selector: 'app-thong-ke',
  imports: [RouterLink, IconComponent],
  templateUrl: './thong-ke.component.html',
  styleUrl: './thong-ke.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThongKeComponent implements OnInit {
  private readonly api = inject(API_SERVICE);
  private readonly toast = inject(ToastService);

  protected readonly initialRange = monthRange();
  protected readonly from = signal(this.initialRange.from);
  protected readonly to = signal(this.initialRange.to);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly data = signal<MonthStatsResponse | null>(null);

  private requestId = 0;

  protected readonly today = todayISO();

  // Các hàm & bảng tra cứu dùng trong template
  protected readonly formatNumber = formatNumber;
  protected readonly formatDecimal = formatDecimal;
  protected readonly formatVnd = formatVnd;
  protected readonly formatCompactVnd = formatCompactVnd;
  protected readonly formatDuration = formatDuration;
  protected readonly formatDayMonth = formatDayMonth;
  protected readonly formatDateVN = formatDateVN;
  protected readonly weekdayShort = weekdayShort;
  protected readonly isWeekend = isWeekend;

  protected readonly pcColumns: readonly ColumnDef[] = [
    { key: 'pc_lt25', label: '<25tr', hint: 'Lắp đặt PC — đơn dưới 25 triệu' },
    { key: 'pc_25_50', label: '25–50tr', hint: 'Lắp đặt PC — đơn từ 25 đến 50 triệu' },
    { key: 'pc_50_100', label: '50–100tr', hint: 'Lắp đặt PC — đơn từ 50 đến 100 triệu' },
    { key: 'pc_100_200', label: '100–200tr', hint: 'Lắp đặt PC — đơn từ 100 đến 200 triệu' },
    { key: 'pc_gt200', label: '>200tr', hint: 'Lắp đặt PC — đơn trên 200 triệu' },
  ];

  protected readonly serviceColumns: readonly ColumnDef[] = [
    { key: 'bh_nha_khach', label: 'BH tại nhà khách', hint: 'Bảo hành — hoàn thành tại nhà khách' },
    { key: 'bh_showroom', label: 'BH tại showroom', hint: 'Bảo hành — hoàn thành tại showroom' },
    { key: 'bao_duong', label: 'Bảo dưỡng', hint: 'Bảo dưỡng – nâng cấp PC/laptop' },
    { key: 'test_san_pham', label: 'Test SP', hint: 'Test sản phẩm' },
    { key: 'dong_hang_shopee', label: 'Đóng hàng Shopee', hint: 'Đóng hàng Shopee' },
    { key: 'bh_dung_han', label: 'BH đúng hạn', hint: 'Bảo hành đúng hạn 7 ngày – 10 ngày' },
    { key: 'danh_gia_google', label: 'Đánh giá Google', hint: 'Đánh giá Google' },
  ];

  protected readonly rows = computed<MonthStatsRow[]>(() => this.data()?.rows ?? []);
  protected readonly summary = computed(() => this.data()?.summary ?? { kpi: 0, km: 0, fee: 0, ot: 0, shopee: 0, pc: 0 });
  protected readonly totalDays = computed(() => this.rows().length);
  protected readonly isRefreshing = computed(() => this.loading() && this.data() !== null);

  protected readonly rangeTitle = computed(() => {
    const from = this.from();
    const to = this.to();
    return isSameMonth(from, to) ? formatMonthYear(from) : `${formatDateVN(from)} – ${formatDateVN(to)}`;
  });

  protected readonly rangeSubtitle = computed(() => {
    const from = this.from();
    const to = this.to();
    const days = daysBetween(from, to);
    if (isSameMonth(from, to)) {
      return `${days} ngày · ${weekdayLong(from).toLowerCase()} đầu tháng đến ${weekdayLong(to).toLowerCase()} cuối tháng`;
    }
    return `${days} ngày · ${formatDateVN(from)} → ${formatDateVN(to)}`;
  });

  protected readonly isCurrentMonthSelected = computed(() => {
    const current = monthRange();
    return this.from() === current.from && this.to() === current.to;
  });

  protected readonly kpiDays = computed(() => this.rows().filter((row) => row.kpi_value > 0).length);
  protected readonly otDays = computed(() => this.rows().filter((row) => row.overtime_minutes > 0).length);
  protected readonly pcDays = computed(() => this.rows().filter((row) => PC_COUNT_KEYS.some((key) => row[key] > 0)).length);

  protected readonly avgKm = computed(() => {
    const days = this.totalDays();
    return days ? this.summary().km / days : 0;
  });
  protected readonly avgFee = computed(() => {
    const days = this.totalDays();
    return days ? this.summary().fee / days : 0;
  });
  protected readonly avgShopee = computed(() => {
    const days = this.totalDays();
    return days ? this.summary().shopee / days : 0;
  });

  protected readonly statCards = computed<SummaryCard[]>(() => {
    const s = this.summary();
    return [
      {
        label: 'Quãng đường',
        value: formatDecimal(s.km),
        unit: 'km',
        icon: 'route',
        tone: 'km',
        iconClass: 'bg-blue-soft text-blue',
        foot: `Trung bình ${formatDecimal(this.avgKm())} km/ngày`,
      },
      {
        label: 'Gửi xe',
        value: formatNumber(s.fee),
        unit: 'đ',
        icon: 'receipt',
        tone: 'fee',
        iconClass: 'bg-amber-soft text-amber',
        foot: `Trung bình ${formatNumber(this.avgFee())} đ/ngày`,
      },
      {
        label: 'Tăng ca',
        value: formatNumber(s.ot),
        unit: 'phút',
        icon: 'clock',
        tone: 'ot',
        iconClass: 'bg-violet-soft text-violet',
        foot: `≈ ${formatDuration(s.ot)} · ${this.otDays()} ngày`,
      },
      {
        label: 'Shopee',
        value: formatNumber(s.shopee),
        unit: 'đơn',
        icon: 'package',
        tone: 'shopee',
        iconClass: 'bg-[#fdefe9] text-[#cb5a3b]',
        foot: `Trung bình ${formatDecimal(this.avgShopee())} đơn/ngày`,
      },
      {
        label: 'Lắp đặt PC',
        value: formatNumber(s.pc),
        unit: 'máy',
        icon: 'monitor',
        tone: 'pc',
        iconClass: 'bg-accent-soft text-accent',
        foot: `${this.pcDays()} ngày có lắp đặt PC`,
      },
    ];
  });

  protected readonly skeletonCards = [1, 2, 3, 4, 5, 6];

  /** Tổng từng cột của bảng (dùng cho dòng "Tổng cộng" cuối bảng) */
  protected readonly totals = computed<MonthStatsRow>(() => {
    const acc = this.emptyRow();
    for (const row of this.rows()) {
      acc.kpi_value += row.kpi_value;
      for (const key of PC_COUNT_KEYS) acc[key] += row[key];
      for (const key of SERVICE_COUNT_KEYS) acc[key] += row[key];
      acc.km += row.km;
      acc.extra_fee += row.extra_fee;
      acc.overtime_minutes += row.overtime_minutes;
    }
    acc.km = Math.round(acc.km * 10) / 10;
    return acc;
  });

  ngOnInit(): void {
    void this.loadStats();
  }

  protected isToday(date: string): boolean {
    return date === this.today;
  }

  protected onFromChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    if (!isValidISODate(value)) {
      input.value = this.from();
      return;
    }

    const currentTo = this.to();
    if (value > currentTo) {
      this.applyRange(value, value);
      return;
    }
    if (daysBetween(value, currentTo) > MAX_RANGE_DAYS) {
      this.toast.info(`Khoảng thời gian tối đa ${MAX_RANGE_DAYS} ngày. Đã tự điều chỉnh ngày kết thúc.`);
      this.applyRange(value, addDays(value, MAX_RANGE_DAYS - 1));
      return;
    }
    this.applyRange(value, currentTo);
  }

  protected onToChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = input.value;
    if (!isValidISODate(value)) {
      input.value = this.to();
      return;
    }

    const currentFrom = this.from();
    if (value < currentFrom) {
      this.applyRange(value, value);
      return;
    }
    if (daysBetween(currentFrom, value) > MAX_RANGE_DAYS) {
      this.toast.info(`Khoảng thời gian tối đa ${MAX_RANGE_DAYS} ngày. Đã tự điều chỉnh ngày bắt đầu.`);
      this.applyRange(addDays(value, -(MAX_RANGE_DAYS - 1)), value);
      return;
    }
    this.applyRange(currentFrom, value);
  }

  protected previousMonth(): void {
    const range = shiftMonthRange(this.from(), -1);
    this.applyRange(range.from, range.to);
  }

  protected nextMonth(): void {
    const range = shiftMonthRange(this.from(), 1);
    this.applyRange(range.from, range.to);
  }

  protected selectCurrentMonth(): void {
    const range = monthRange();
    if (this.from() === range.from && this.to() === range.to) return;
    this.applyRange(range.from, range.to);
  }

  protected retry(): void {
    void this.loadStats();
  }

  private applyRange(from: string, to: string): void {
    if (from === this.from() && to === this.to()) return;
    this.from.set(from);
    this.to.set(to);
    void this.loadStats();
  }

  private async loadStats(): Promise<void> {
    const requestId = ++this.requestId;
    this.loading.set(true);
    this.error.set(null);

    try {
      const response = await this.api.getMonthStats(this.from(), this.to());
      if (requestId !== this.requestId) return;
      this.data.set(response);
    } catch (error) {
      if (requestId !== this.requestId) return;
      console.error('[ThongKe] Không tải được số liệu thống kê.', error);
      this.data.set(null);
      this.error.set('Không thể tải số liệu thống kê. Vui lòng thử lại.');
    } finally {
      if (requestId === this.requestId) {
        this.loading.set(false);
      }
    }
  }

  private emptyRow(): MonthStatsRow {
    return {
      ...createEmptyDailyStat(''),
      km: 0,
      extra_fee: 0,
      overtime_minutes: 0,
    };
  }
}
