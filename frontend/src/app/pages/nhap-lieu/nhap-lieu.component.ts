import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  WritableSignal,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/icon/icon.component';
import { API_SERVICE } from '../../services/api.service';
import { ConfirmService } from '../../services/confirm.service';
import { ToastService } from '../../services/toast.service';
import { Overtime } from '../../models/overtime.model';
import { Trip } from '../../models/trip.model';
import {
  addDays,
  formatDateVN,
  formatDayMonth,
  formatLongDate,
  formatTime,
  isValidISODate,
  todayISO,
  weekdayLong,
} from '../../utils/date.utils';
import {
  digitsOnly,
  formatDecimal,
  formatNumber,
  parseDigits,
  parseKmInput,
  roundKm,
} from '../../utils/format.utils';

const MAX_KM_PER_TRIP = 9999;
const MAX_FEE_PER_TRIP = 99_999_999;
const MAX_OVERTIME_MINUTES = 1440;

interface TripFieldSignals {
  km: WritableSignal<string | null>;
  fee: WritableSignal<string | null>;
  form: WritableSignal<string | null>;
}

@Component({
  selector: 'app-nhap-lieu',
  imports: [RouterLink, IconComponent],
  templateUrl: './nhap-lieu.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NhapLieuComponent implements OnInit {
  private readonly api = inject(API_SERVICE);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  private readonly route = inject(ActivatedRoute);
  private readonly kmInputEl = viewChild<ElementRef<HTMLInputElement>>('kmField');

  protected readonly today = todayISO();
  protected readonly selectedDate = signal(this.today);
  protected readonly loadingDay = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly trips = signal<Trip[]>([]);
  protected readonly overtime = signal<Overtime | null>(null);

  // Biểu mẫu thêm chuyến đi
  protected readonly kmInput = signal('');
  protected readonly feeDisplay = signal('');
  protected readonly noteInput = signal('');
  protected readonly kmError = signal<string | null>(null);
  protected readonly feeError = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly savingTrip = signal(false);

  // Sửa chuyến đi tại chỗ
  protected readonly editingTripId = signal<number | null>(null);
  protected readonly editKm = signal('');
  protected readonly editFeeDisplay = signal('');
  protected readonly editNote = signal('');
  protected readonly editKmError = signal<string | null>(null);
  protected readonly editFeeError = signal<string | null>(null);
  protected readonly editFormError = signal<string | null>(null);
  protected readonly savingEdit = signal(false);

  // Xóa chuyến
  protected readonly pendingDeleteId = signal<number | null>(null);
  protected readonly deletingId = signal<number | null>(null);

  // Tăng ca
  protected readonly otInput = signal('0');
  protected readonly savingOvertime = signal(false);

  private dayRequestId = 0;

  protected readonly formatDecimal = formatDecimal;
  protected readonly formatNumber = formatNumber;
  protected readonly formatTime = formatTime;
  protected readonly formatDateVN = formatDateVN;
  protected readonly formatDayMonth = formatDayMonth;
  protected readonly weekdayLong = weekdayLong;

  protected readonly loadedAt = signal('');
  protected readonly skeletonRows = [1, 2, 3];

  protected readonly isToday = computed(() => this.selectedDate() === this.today);
  protected readonly dayTitle = computed(() => formatLongDate(this.selectedDate()));
  protected readonly isBusy = computed(() => this.loadingDay() || this.loadError() !== null);
  protected readonly interactionLocked = computed(
    () =>
      this.savingTrip() ||
      this.savingEdit() ||
      this.savingOvertime() ||
      this.deletingId() !== null,
  );

  protected readonly totalKm = computed(() =>
    roundKm(this.trips().reduce((sum, trip) => sum + (Number(trip.km) || 0), 0)),
  );
  protected readonly totalFee = computed(() =>
    this.trips().reduce((sum, trip) => sum + (Number(trip.extra_fee) || 0), 0),
  );
  protected readonly savedOvertimeMinutes = computed(() => this.overtime()?.minutes ?? 0);

  protected readonly feeValue = computed(() => parseDigits(this.feeDisplay()));
  protected readonly editFeeValue = computed(() => parseDigits(this.editFeeDisplay()));

  protected readonly formDirty = computed(
    () => this.kmInput().trim() !== '' || this.feeDisplay() !== '' || this.noteInput().trim() !== '',
  );

  private readonly editingTrip = computed(
    () => this.trips().find((trip) => trip.id === this.editingTripId()) ?? null,
  );

  protected readonly editDirty = computed(() => {
    const trip = this.editingTrip();
    if (!trip) return false;
    const parsedKm = parseKmInput(this.editKm().trim());
    return !(
      parsedKm !== null &&
      roundKm(parsedKm) === trip.km &&
      this.editFeeValue() === trip.extra_fee &&
      this.editNote().trim() === (trip.note ?? '')
    );
  });

  protected readonly otValue = computed<number | null>(() => {
    const raw = this.otInput().trim();
    if (raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  });

  protected readonly otError = computed<string | null>(() => {
    const raw = this.otInput().trim();
    if (raw === '') return 'Vui lòng nhập số phút tăng ca.';
    const value = Number(raw);
    if (!Number.isFinite(value) || !Number.isInteger(value)) return 'Số phút phải là số nguyên.';
    if (value < 0) return 'Số phút không được âm.';
    if (value > MAX_OVERTIME_MINUTES) return 'Tối đa 1.440 phút mỗi ngày.';
    return null;
  });

  protected readonly otDirty = computed(() => this.otValue() !== this.savedOvertimeMinutes());

  protected readonly hasUnsavedChanges = computed(
    () => this.formDirty() || this.otDirty() || this.editDirty(),
  );

  ngOnInit(): void {
    const queryDate = this.route.snapshot.queryParamMap.get('date');
    const initialDate = isValidISODate(queryDate) ? queryDate : this.today;
    void this.loadDay(initialDate);
  }

  /** Guard khi rời trang qua điều hướng (sidebar, nút quay lại trình duyệt, …) */
  canDeactivate(): boolean | Promise<boolean> {
    if (!this.hasUnsavedChanges()) return true;
    return this.confirm.ask({
      title: 'Rời trang Nhập liệu?',
      message:
        'Bạn có thông tin chuyến đi hoặc tăng ca chưa lưu. Nếu rời trang, các thay đổi này sẽ không được giữ lại.',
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

    if (this.hasUnsavedChanges()) {
      const accepted = await this.confirm.ask({
        title: 'Chuyển sang ngày khác?',
        message:
          'Bạn có thông tin chưa lưu trong ngày hiện tại. Nếu chuyển ngày, các thay đổi này sẽ bị bỏ.',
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
    this.pendingDeleteId.set(null);
    this.deletingId.set(null);
    this.resetTripForm();
    this.cancelEdit();
    this.trips.set([]);
    this.overtime.set(null);
    this.otInput.set('0');

    try {
      const [trips, overtime] = await Promise.all([
        this.api.getTrips(date),
        this.api.getOvertime(date),
      ]);
      if (requestId !== this.dayRequestId) return;

      this.trips.set(trips);
      this.overtime.set(overtime);
      this.otInput.set(String(overtime?.minutes ?? 0));
    } catch (error) {
      if (requestId !== this.dayRequestId) return;
      console.error('[NhapLieu] Không tải được dữ liệu trong ngày.', error);
      this.loadError.set('Không thể tải dữ liệu của ngày này. Vui lòng thử lại.');
    } finally {
      if (requestId === this.dayRequestId) {
        this.loadingDay.set(false);
      }
    }
  }

  // ───────────────────────── Kiểm tra dữ liệu chuyến đi ─────────────────────────

  /** Dùng chung cho thêm mới và sửa chuyến; trả về null nếu dữ liệu chưa hợp lệ. */
  private validateTripFields(
    kmRaw: string,
    fee: number,
    errors: TripFieldSignals,
    zeroMessage = 'Nhập số km hoặc phụ phí lớn hơn 0 để thêm chuyến.',
  ): { km: number; fee: number } | null {
    errors.km.set(null);
    errors.fee.set(null);
    errors.form.set(null);

    if (kmRaw === '') {
      errors.km.set('Vui lòng nhập số km.');
      return null;
    }
    const parsedKm = parseKmInput(kmRaw);
    if (parsedKm === null) {
      errors.km.set('Số km không hợp lệ.');
      return null;
    }
    if (parsedKm < 0) {
      errors.km.set('Số km không được âm.');
      return null;
    }
    if (parsedKm > MAX_KM_PER_TRIP) {
      errors.km.set(`Mỗi chuyến tối đa ${formatNumber(MAX_KM_PER_TRIP)} km.`);
      return null;
    }
    const km = roundKm(parsedKm);

    if (fee > MAX_FEE_PER_TRIP) {
      errors.fee.set(`Phụ phí mỗi chuyến tối đa ${formatNumber(MAX_FEE_PER_TRIP)} đ.`);
      return null;
    }
    if (km === 0 && fee === 0) {
      errors.form.set(zeroMessage);
      return null;
    }
    return { km, fee };
  }

  // ───────────────────────── Biểu mẫu thêm chuyến ─────────────────────────

  protected onKmInput(event: Event): void {
    this.kmInput.set((event.target as HTMLInputElement).value);
    this.kmError.set(null);
    this.formError.set(null);
  }

  protected onFeeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = digitsOnly(input.value);
    const formatted = digits ? formatNumber(Number(digits)) : '';
    this.feeDisplay.set(formatted);
    // Giữ nguyên định dạng hàng nghìn ngay trên ô nhập.
    input.value = formatted;
    this.feeError.set(null);
    this.formError.set(null);
  }

  protected onNoteInput(event: Event): void {
    this.noteInput.set((event.target as HTMLInputElement).value);
  }

  protected resetTripForm(): void {
    this.kmInput.set('');
    this.feeDisplay.set('');
    this.noteInput.set('');
    this.kmError.set(null);
    this.feeError.set(null);
    this.formError.set(null);
  }

  protected async addTrip(): Promise<void> {
    if (this.savingTrip() || this.isBusy()) return;

    const parsed = this.validateTripFields(this.kmInput().trim(), this.feeValue(), {
      km: this.kmError,
      fee: this.feeError,
      form: this.formError,
    });
    if (!parsed) return;

    this.savingTrip.set(true);
    const date = this.selectedDate();
    try {
      const created = await this.api.addTrip({
        date,
        km: parsed.km,
        extra_fee: parsed.fee,
        note: this.noteInput().trim(),
      });

      if (this.selectedDate() === date) {
        this.trips.update((list) => [...list, created]);
        this.resetTripForm();
        this.toast.success(`Đã thêm chuyến ${formatDecimal(created.km)} km.`);
        setTimeout(() => this.kmInputEl()?.nativeElement.focus(), 0);
      }
    } catch (error) {
      console.error('[NhapLieu] Không thêm được chuyến đi.', error);
      this.toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'Không thể thêm chuyến đi. Vui lòng thử lại.',
      );
    } finally {
      this.savingTrip.set(false);
    }
  }

  // ───────────────────────── Sửa chuyến ─────────────────────────

  protected async startEdit(trip: Trip): Promise<void> {
    if (this.savingEdit() || this.deletingId() !== null) return;
    if (this.editingTripId() === trip.id) return;

    if (this.editingTripId() !== null && this.editDirty()) {
      const accepted = await this.confirm.ask({
        title: 'Bỏ thay đổi chuyến đang sửa?',
        message:
          'Bạn có thay đổi chưa lưu ở chuyến đang sửa. Nếu chuyển sang sửa chuyến khác, các thay đổi này sẽ bị bỏ.',
        confirmLabel: 'Sửa chuyến khác',
        cancelLabel: 'Ở lại',
      });
      if (!accepted) return;
    }

    this.beginEdit(trip);
  }

  private beginEdit(trip: Trip): void {
    this.pendingDeleteId.set(null);
    this.editingTripId.set(trip.id);
    this.editKm.set(formatDecimal(trip.km));
    this.editFeeDisplay.set(trip.extra_fee > 0 ? formatNumber(trip.extra_fee) : '');
    this.editNote.set(trip.note ?? '');
    this.editKmError.set(null);
    this.editFeeError.set(null);
    this.editFormError.set(null);
  }

  protected cancelEdit(): void {
    this.editingTripId.set(null);
    this.editKm.set('');
    this.editFeeDisplay.set('');
    this.editNote.set('');
    this.editKmError.set(null);
    this.editFeeError.set(null);
    this.editFormError.set(null);
  }

  protected onEditKmInput(event: Event): void {
    this.editKm.set((event.target as HTMLInputElement).value);
    this.editKmError.set(null);
    this.editFormError.set(null);
  }

  protected onEditFeeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = digitsOnly(input.value);
    const formatted = digits ? formatNumber(Number(digits)) : '';
    this.editFeeDisplay.set(formatted);
    input.value = formatted;
    this.editFeeError.set(null);
    this.editFormError.set(null);
  }

  protected onEditNoteInput(event: Event): void {
    this.editNote.set((event.target as HTMLInputElement).value);
  }

  protected async saveEdit(trip: Trip): Promise<void> {
    if (this.savingEdit() || this.isBusy()) return;

    const parsed = this.validateTripFields(
      this.editKm().trim(),
      this.editFeeValue(),
      {
        km: this.editKmError,
        fee: this.editFeeError,
        form: this.editFormError,
      },
      'Nhập số km hoặc phụ phí lớn hơn 0 để lưu chuyến.',
    );
    if (!parsed) return;

    this.savingEdit.set(true);
    const date = this.selectedDate();
    try {
      const updated = await this.api.updateTrip(trip.id, {
        km: parsed.km,
        extra_fee: parsed.fee,
        note: this.editNote().trim(),
      });

      if (this.selectedDate() === date) {
        this.trips.update((list) => list.map((item) => (item.id === updated.id ? updated : item)));
        this.cancelEdit();
        this.toast.success(`Đã cập nhật chuyến ${formatDecimal(updated.km)} km.`);
      }
    } catch (error) {
      console.error('[NhapLieu] Không cập nhật được chuyến đi.', error);
      this.toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'Không thể cập nhật chuyến đi. Vui lòng thử lại.',
      );
    } finally {
      this.savingEdit.set(false);
    }
  }

  // ───────────────────────── Xóa chuyến ─────────────────────────

  protected requestDelete(id: number): void {
    if (this.deletingId() !== null) return;
    this.pendingDeleteId.set(id);
  }

  protected cancelDelete(): void {
    this.pendingDeleteId.set(null);
  }

  protected async confirmDelete(trip: Trip): Promise<void> {
    if (this.deletingId() !== null) return;

    this.deletingId.set(trip.id);
    const date = this.selectedDate();
    try {
      await this.api.deleteTrip(trip.id);
      if (this.selectedDate() === date) {
        this.trips.update((list) => list.filter((item) => item.id !== trip.id));
        this.pendingDeleteId.set(null);
        if (this.editingTripId() === trip.id) this.cancelEdit();
        this.toast.success('Đã xóa chuyến đi.');
      }
    } catch (error) {
      console.error('[NhapLieu] Không xóa được chuyến đi.', error);
      this.toast.error('Không thể xóa chuyến đi. Vui lòng thử lại.');
    } finally {
      this.deletingId.set(null);
    }
  }

  // ───────────────────────── Tăng ca ─────────────────────────

  protected onOvertimeInput(event: Event): void {
    this.otInput.set((event.target as HTMLInputElement).value);
  }

  protected addOvertime(delta: number): void {
    const current = this.otValue();
    const base = current === null || !Number.isFinite(current) ? 0 : Math.max(0, Math.round(current));
    const next = Math.min(MAX_OVERTIME_MINUTES, base + delta);
    this.otInput.set(String(next));
  }

  protected resetOvertime(): void {
    this.otInput.set(String(this.savedOvertimeMinutes()));
  }

  protected async saveOvertime(): Promise<void> {
    if (this.savingOvertime() || this.isBusy() || this.otError() || !this.otDirty()) return;
    const minutes = this.otValue();
    if (minutes === null) return;

    this.savingOvertime.set(true);
    const date = this.selectedDate();
    try {
      await this.api.upsertOvertime(date, minutes);
      if (this.selectedDate() === date) {
        this.overtime.set({ date, minutes });
        this.otInput.set(String(minutes));
        this.toast.success(
          minutes > 0
            ? `Đã lưu ${formatNumber(minutes)} phút tăng ca.`
            : 'Đã đặt tăng ca ngày này về 0 phút.',
        );
      }
    } catch (error) {
      console.error('[NhapLieu] Không lưu được tăng ca.', error);
      this.toast.error(
        error instanceof Error && error.message
          ? error.message
          : 'Không thể lưu tăng ca. Vui lòng thử lại.',
      );
    } finally {
      this.savingOvertime.set(false);
    }
  }
}
