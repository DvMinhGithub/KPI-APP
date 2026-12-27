import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IconComponent, IconName } from '../../shared/icon/icon.component';
import { API_SERVICE } from '../../services/api.service';
import { ConfirmService } from '../../services/confirm.service';
import { ToastService } from '../../services/toast.service';
import {
  DailyStat,
  DailyStatCountKey,
  KPI_COEFFICIENTS,
  PC_COUNT_KEYS,
  SERVICE_COUNT_KEYS,
  computeKpiValue,
  createEmptyDailyStat,
  kpiUnitValue,
} from '../../models/daily-stat.model';
import {
  addDays,
  formatDayMonth,
  formatLongDate,
  isValidISODate,
  todayISO,
} from '../../utils/date.utils';
import {
  formatCompactVnd,
  formatNumber,
  formatVnd,
} from '../../utils/format.utils';

interface PcItem {
  key: DailyStatCountKey;
  label: string;
  desc: string;
  shortLabel: string;
}

interface ServiceItem {
  key: DailyStatCountKey;
  label: string;
  desc: string;
  icon: IconName;
}

interface KpiBreakdownRow {
  key: DailyStatCountKey;
  label: string;
  count: number;
  unitValue: number;
  amount: number;
}

const MAX_COUNT = 9999;
const ALL_COUNT_KEYS: readonly DailyStatCountKey[] = [...PC_COUNT_KEYS, ...SERVICE_COUNT_KEYS];

@Component({
  selector: 'app-nhap-kpi',
  imports: [RouterLink, IconComponent],
  templateUrl: './nhap-kpi.component.html',
  styleUrl: './nhap-kpi.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NhapKpiComponent implements OnInit {
  private readonly api = inject(API_SERVICE);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly route = inject(ActivatedRoute);

  protected readonly today = todayISO();
  protected readonly selectedDate = signal(this.today);
  protected readonly loadingDay = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly form = signal<DailyStat>(createEmptyDailyStat(this.today));
  protected readonly baseline = signal<DailyStat>(createEmptyDailyStat(this.today));
  protected readonly hasSavedRecord = signal(false);
  protected readonly savedAt = signal<Date | null>(null);

  private dayRequestId = 0;

  protected readonly formatNumber = formatNumber;
  protected readonly formatVnd = formatVnd;
  protected readonly formatCompactVnd = formatCompactVnd;
  protected readonly formatLongDate = formatLongDate;
  protected readonly formatDayMonth = formatDayMonth;

  /** Hệ số (nghìn đồng/đơn vị) hiển thị cạnh từng mục */
  protected readonly coefficients = KPI_COEFFICIENTS;
  protected readonly unitValue = kpiUnitValue;

  protected readonly pcItems: readonly PcItem[] = [
    { key: 'pc_lt25', label: '<25tr', desc: 'Đơn dưới 25 triệu', shortLabel: 'Lắp đặt PC dưới 25 triệu' },
    { key: 'pc_25_50', label: '25–50tr', desc: 'Đơn từ 25 – 50 triệu', shortLabel: 'Lắp đặt PC từ 25 đến 50 triệu' },
    { key: 'pc_50_100', label: '50–100tr', desc: 'Đơn từ 50 – 100 triệu', shortLabel: 'Lắp đặt PC từ 50 đến 100 triệu' },
    { key: 'pc_100_200', label: '100–200tr', desc: 'Đơn từ 100 – 200 triệu', shortLabel: 'Lắp đặt PC từ 100 đến 200 triệu' },
    { key: 'pc_gt200', label: '>200tr', desc: 'Đơn trên 200 triệu', shortLabel: 'Lắp đặt PC trên 200 triệu' },
  ];

  protected readonly serviceItems: readonly ServiceItem[] = [
    {
      key: 'bh_nha_khach',
      label: 'BH tại nhà khách',
      desc: 'Bảo hành – hoàn thành tại nhà khách',
      icon: 'map-pin',
    },
    {
      key: 'bh_showroom',
      label: 'BH tại showroom',
      desc: 'Bảo hành – hoàn thành tại showroom',
      icon: 'shield',
    },
    {
      key: 'bao_duong',
      label: 'Bảo dưỡng – nâng cấp PC/laptop',
      desc: 'Vệ sinh, bảo dưỡng hoặc nâng cấp máy',
      icon: 'sparkles',
    },
    {
      key: 'test_san_pham',
      label: 'Test sản phẩm',
      desc: 'Kiểm tra, test linh kiện và thiết bị',
      icon: 'circle-check',
    },
    {
      key: 'dong_hang_shopee',
      label: 'Đóng hàng Shopee',
      desc: 'Số đơn đã đóng gói và gửi đi',
      icon: 'package',
    },
    {
      key: 'bh_dung_han',
      label: 'BH đúng hạn 7 – 10 ngày',
      desc: 'Bảo hành hoàn thành đúng hạn 7 – 10 ngày',
      icon: 'clock',
    },
    {
      key: 'danh_gia_google',
      label: 'Đánh giá Google',
      desc: 'Số đánh giá khách hàng đã gửi',
      icon: 'trending-up',
    },
  ];

  protected readonly isToday = computed(() => this.selectedDate() === this.today);
  protected readonly isBusy = computed(() => this.loadingDay() || this.loadError() !== null);

  protected readonly dirty = computed(() => !this.statsEqual(this.form(), this.baseline()));
  protected readonly pcCount = computed(() => PC_COUNT_KEYS.reduce((sum, key) => sum + this.form()[key], 0));
  protected readonly serviceCount = computed(() =>
    SERVICE_COUNT_KEYS.reduce((sum, key) => sum + this.form()[key], 0),
  );
  protected readonly totalWorks = computed(() => this.pcCount() + this.serviceCount());

  /** Diễn giải cách tính KPI: chỉ gồm các mục có số lượng > 0 */
  protected readonly kpiBreakdown = computed<KpiBreakdownRow[]>(() => {
    const stat = this.form();
    const entries: { key: DailyStatCountKey; label: string }[] = [
      ...this.pcItems.map((item) => ({ key: item.key, label: `Lắp PC ${item.label}` })),
      ...this.serviceItems.map((item) => ({ key: item.key, label: item.label })),
    ];
    return entries
      .filter(({ key }) => stat[key] > 0)
      .map(({ key, label }) => ({
        key,
        label,
        count: stat[key],
        unitValue: kpiUnitValue(key),
        amount: stat[key] * kpiUnitValue(key),
      }));
  });

  protected readonly savedAtText = computed(() => {
    const date = this.savedAt();
    if (!date) return '';
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  });

  ngOnInit(): void {
    const queryDate = this.route.snapshot.queryParamMap.get('date');
    const initialDate = isValidISODate(queryDate) ? queryDate : this.today;
    void this.loadDay(initialDate);
  }

  /** Guard khi rời trang qua điều hướng (sidebar, nút quay lại trình duyệt, …) */
  canDeactivate(): boolean | Promise<boolean> {
    if (!this.dirty()) return true;
    return this.confirm.ask({
      title: 'Rời trang Nhập KPI?',
      message:
        'Bạn có thay đổi KPI chưa lưu. Nếu rời trang, các thay đổi này sẽ không được giữ lại.',
      confirmLabel: 'Rời trang',
      cancelLabel: 'Ở lại',
    });
  }

  // ───────────────────────── Chọn ngày ─────────────────────────

  protected onDateInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    void this.changeDate(input.value, input);
  }

  protected previousDay(): void {
    void this.changeDate(addDays(this.selectedDate(), -1));
  }

  protected nextDay(): void {
    void this.changeDate(addDays(this.selectedDate(), 1));
  }

  protected goToday(): void {
    void this.changeDate(this.today);
  }

  protected retryLoad(): void {
    void this.loadDay(this.selectedDate(), false);
  }

  private async changeDate(nextDate: string, input?: HTMLInputElement): Promise<void> {
    if (!isValidISODate(nextDate)) {
      if (input) input.value = this.selectedDate();
      return;
    }
    if (nextDate === this.selectedDate()) return;

    if (this.saving()) return;

    if (this.dirty()) {
      const accepted = await this.confirm.ask({
        title: 'Chuyển sang ngày khác?',
        message:
          'Bạn có thay đổi KPI chưa lưu trong ngày hiện tại. Nếu chuyển ngày, các thay đổi này sẽ bị bỏ.',
        confirmLabel: 'Chuyển ngày',
        cancelLabel: 'Ở lại',
      });
      if (!accepted) {
        if (input) input.value = this.selectedDate();
        return;
      }
    }

    await this.loadDay(nextDate);
  }

  private async loadDay(date: string, updateSelection = true): Promise<void> {
    const requestId = ++this.dayRequestId;
    if (updateSelection) this.selectedDate.set(date);

    this.loadingDay.set(true);
    this.loadError.set(null);
    this.hasSavedRecord.set(false);
    this.savedAt.set(null);

    // Đặt form về trạng thái rỗng của ngày mới trong lúc tải để tránh hiển thị nhầm dữ liệu cũ.
    const placeholder = createEmptyDailyStat(date);
    this.applyForm(placeholder);
    this.baseline.set(this.cloneStat(placeholder));

    try {
      const loaded = await this.api.getDailyStat(date);
      if (requestId !== this.dayRequestId) return;

      const next = loaded ? this.cloneStat(loaded) : createEmptyDailyStat(date);
      this.applyForm(next);
      this.baseline.set(this.cloneStat(next));
      this.hasSavedRecord.set(loaded !== null);
    } catch (error) {
      if (requestId !== this.dayRequestId) return;
      console.error('[NhapKpi] Không tải được KPI trong ngày.', error);
      this.loadError.set('Không thể tải KPI của ngày này. Vui lòng thử lại.');
    } finally {
      if (requestId === this.dayRequestId) {
        this.loadingDay.set(false);
      }
    }
  }

  // ───────────────────────── Nhập số lượng ─────────────────────────

  protected bump(key: DailyStatCountKey, delta: number): void {
    if (this.isBusy() || this.saving()) return;
    const next = Math.min(MAX_COUNT, Math.max(0, this.form()[key] + delta));
    this.patchCount(key, next);
  }

  protected onCountInput(key: DailyStatCountKey, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D+/g, '').slice(0, 4);
    const value = digits ? Math.min(MAX_COUNT, Number(digits)) : 0;
    input.value = String(value);
    this.patchCount(key, value);
  }

  protected onNoteInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.form.update((current) => ({ ...current, note: value }));
  }

  protected selectAll(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  // ───────────────────────── Lưu / hoàn tác ─────────────────────────

  protected resetForm(): void {
    if (!this.dirty() || this.saving()) return;
    this.applyForm(this.cloneStat(this.baseline()));
  }

  protected async save(): Promise<void> {
    if (!this.dirty() || this.isBusy() || this.saving()) return;

    const snapshot = this.cloneStat(this.form());
    this.saving.set(true);
    try {
      await this.api.upsertDailyStat(snapshot);
      if (this.selectedDate() !== snapshot.date) return;

      this.applyForm(snapshot);
      this.baseline.set(this.cloneStat(this.form()));
      this.hasSavedRecord.set(true);
      this.savedAt.set(new Date());
      this.toast.success(`Đã lưu KPI ngày ${formatDayMonth(snapshot.date)}.`);
    } catch (error) {
      console.error('[NhapKpi] Không lưu được KPI ngày.', error);
      this.toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'Không thể lưu KPI ngày. Vui lòng thử lại.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  // ───────────────────────── Hàm nội bộ ─────────────────────────

  private patchCount(key: DailyStatCountKey, value: number): void {
    this.form.update((current) => {
      const next: DailyStat = { ...current, [key]: value };
      next.kpi_value = computeKpiValue(next);
      return next;
    });
  }

  /** Cập nhật form từ một bản ghi (KPI được tính lại từ số lượng × hệ số). */
  private applyForm(stat: DailyStat): void {
    const copy = this.cloneStat(stat);
    copy.kpi_value = computeKpiValue(copy);
    this.form.set(copy);
  }

  private cloneStat(stat: DailyStat): DailyStat {
    return {
      date: stat.date,
      pc_lt25: stat.pc_lt25,
      pc_25_50: stat.pc_25_50,
      pc_50_100: stat.pc_50_100,
      pc_100_200: stat.pc_100_200,
      pc_gt200: stat.pc_gt200,
      bh_nha_khach: stat.bh_nha_khach,
      bh_showroom: stat.bh_showroom,
      bao_duong: stat.bao_duong,
      test_san_pham: stat.test_san_pham,
      dong_hang_shopee: stat.dong_hang_shopee,
      bh_dung_han: stat.bh_dung_han,
      danh_gia_google: stat.danh_gia_google,
      note: typeof stat.note === 'string' ? stat.note.trim() : '',
      kpi_value: stat.kpi_value,
    };
  }

  private statsEqual(a: DailyStat, b: DailyStat): boolean {
    if (a.date !== b.date || a.kpi_value !== b.kpi_value) return false;
    if ((a.note ?? '').trim() !== (b.note ?? '').trim()) return false;
    return ALL_COUNT_KEYS.every((key) => a[key] === b[key]);
  }
}
