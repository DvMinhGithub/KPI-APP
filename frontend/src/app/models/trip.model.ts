export interface Trip {
  id: number;
  /** Ngày của chuyến đi, định dạng YYYY-MM-DD */
  date: string;
  km: number;
  /** Gửi xe / phụ phí, đơn vị VNĐ */
  extra_fee: number;
  note?: string;
  /** Thời điểm tạo, chuỗi ISO 8601 */
  created_at: string;
}

export type NewTrip = Omit<Trip, 'id' | 'created_at'>;

/** Các trường được phép chỉnh sửa của một chuyến đã nhập. */
export type TripChanges = Pick<NewTrip, 'km' | 'extra_fee' | 'note'>;
