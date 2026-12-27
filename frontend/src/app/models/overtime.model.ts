export interface Overtime {
  /** Ngày làm thêm, định dạng YYYY-MM-DD */
  date: string;
  /** Số phút tăng ca */
  minutes: number;
  note?: string;
}
