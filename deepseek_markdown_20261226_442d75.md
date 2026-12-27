# KPI Tracker — Frontend (Giai đoạn 1: Mock BE bằng JSON / localStorage)

Web app cá nhân (1 người dùng, không đăng nhập) dùng để:
- Ghi lại số km di chuyển, tiền phụ phí (gửi xe) và tăng ca mỗi ngày.
- Thống kê số lượng công việc theo từng loại và KPI theo tháng.

> **Giai đoạn hiện tại:** Chỉ build **Frontend (Angular)**. Backend chưa làm — dùng **localStorage** (và file JSON mẫu để seed) làm nơi lưu trữ tạm. Khi làm Backend (Node + Express + SQLite), chỉ cần đổi implementation của `ApiService`, **không sửa component**.

---

## 1. Phạm vi & ràng buộc

- **1 người dùng**, **không cần đăng nhập**.
- **Không cần** xuất/nhập Excel, PDF ở giai đoạn này.
- **Không cần** đồng bộ nhiều thiết bị.
- Dữ liệu giai đoạn 1 lưu ở **localStorage** trình duyệt.
- Có thể mở rộng thành app Android sau này.

---

## 2. Chức năng chính

### 2.1. Nhập liệu hàng ngày

- Chọn ngày.
- Nhập **nhiều chuyến** trong ngày; mỗi chuyến gồm: **KM**, **Gửi xe / phụ phí (VNĐ)**, ghi chú.
- Nhập **tăng ca (phút)** cho ngày đó.
- **Không gắn chuyến đi với loại công việc.**
- Hiển thị tổng KM / tổng phụ phí / tăng ca của ngày.

### 2.2. Nhập KPI / Công việc theo ngày

Nhập số lượng cho các mục:
- **Lắp Đặt PC** theo 5 mức: `<25tr`, `25–50tr`, `50–100tr`, `100–200tr`, `>200tr`.
- BH tại nhà khách – hoàn thành tại nhà khách.
- BH tại showroom.
- Bảo dưỡng – nâng cấp PC/laptop.
- Test sản phẩm.
- Đóng hàng Shopee.
- BH đúng hạn 7 ngày – 10 ngày.
- Đánh giá Google.
- **Tổng KPI (VNĐ)** của ngày.

### 2.3. Thống kê theo tháng

- Lọc theo **Từ ngày → Đến ngày** (mặc định đầu tháng → cuối tháng).
- **Khối tổng hợp đầu trang**:
  - Tổng KPI
  - KM
  - Gửi xe
  - Tăng ca (phút)
  - Shopee
  - PC
- **Bảng chi tiết theo ngày** với các cột:
  - Ngày
  - Nhóm **Lắp Đặt PC** (5 cột con)
  - BH tại nhà khách | BH tại showroom | Bảo dưỡng | Test SP | Đóng hàng Shopee | BH đúng hạn | Đánh giá Google
  - **Tổng** (KPI tiền) | **KM** | **Gửi xe** | **Tăng ca (phút)**
- **Dòng Tổng cuối bảng** cộng toàn bộ các cột.
- Giao diện bảng giống file Excel mẫu.

---

## 3. Công nghệ (giai đoạn 1)

| Thành phần | Công nghệ |
|---|---|
| Framework | Angular (TypeScript) |
| Build tool | Angular CLI |
| UI | TailwindCSS (hoặc CSS thuần) |
| Lưu trữ tạm | **localStorage** (chính) + `assets/mock/seed.json` (dữ liệu mẫu) |
| Gọi dữ liệu | Qua `API_SERVICE` (InjectionToken) → `LocalApiService` |
| Sẵn sàng cho BE | `HttpApiService` viết sẵn, chỉ đổi 1 dòng provider |

**Nguyên tắc kiến trúc:**

```
Component  →  API_SERVICE (interface)
                    ├── LocalApiService   ← dùng bây giờ (localStorage)
                    └── HttpApiService    ← dùng sau (gọi /api/...)
```

Component **không bao giờ** đọc trực tiếp `localStorage` hay gọi `HttpClient`. Tất cả đi qua `API_SERVICE`.

---

## 4. Mô hình dữ liệu

### `Trip`
```ts
export interface Trip {
  id: number;
  date: string;        // YYYY-MM-DD
  km: number;
  extra_fee: number;
  note?: string;
  created_at: string;
}
```

### `Overtime`
```ts
export interface Overtime {
  date: string;        // YYYY-MM-DD
  minutes: number;
  note?: string;
}
```

### `DailyStat`
```ts
export interface DailyStat {
  date: string;
  pc_lt25: number;
  pc_25_50: number;
  pc_50_100: number;
  pc_100_200: number;
  pc_gt200: number;
  bh_nha_khach: number;
  bh_showroom: number;
  bao_duong: number;
  test_san_pham: number;
  dong_hang_shopee: number;
  bh_dung_han: number;
  danh_gia_google: number;
  kpi_value: number;
}
```

### Kết quả tổng hợp tháng
```ts
export interface MonthSummary {
  kpi: number;
  km: number;
  fee: number;
  ot: number;
  shopee: number;
  pc: number;
}

export interface MonthStatsResponse {
  rows: Array<DailyStat & {
    km: number;
    extra_fee: number;
    overtime_minutes: number;
  }>;
  summary: MonthSummary;
}
```

---

## 5. Hợp đồng `ApiService`

```ts
export interface ApiService {
  // Chuyến đi
  getTrips(date: string): Promise<Trip[]>;
  addTrip(trip: Omit<Trip, "id" | "created_at">): Promise<Trip>;
  deleteTrip(id: number): Promise<void>;

  // Tăng ca
  getOvertime(date: string): Promise<Overtime | null>;
  upsertOvertime(date: string, minutes: number): Promise<void>;

  // KPI ngày
  getDailyStat(date: string): Promise<DailyStat | null>;
  upsertDailyStat(stat: DailyStat): Promise<void>;

  // Tổng hợp tháng
  getMonthStats(from: string, to: string): Promise<MonthStatsResponse>;
}

export const API_SERVICE = new InjectionToken<ApiService>("API_SERVICE");
```

---

## 6. Cấu trúc thư mục

```
kpi-tracker/
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── models/
    │   │   │   ├── trip.model.ts
    │   │   │   ├── overtime.model.ts
    │   │   │   └── daily-stat.model.ts
    │   │   ├── services/
    │   │   │   ├── api.service.ts          # interface + InjectionToken
    │   │   │   ├── local-api.service.ts    # dùng bây giờ (localStorage)
    │   │   │   └── http-api.service.ts     # viết sẵn cho giai đoạn 2
    │   │   ├── pages/
    │   │   │   ├── nhap-lieu/
    │   │   │   │   └── nhap-lieu.component.ts
    │   │   │   ├── nhap-kpi/
    │   │   │   │   └── nhap-kpi.component.ts
    │   │   │   └── thong-ke/
    │   │   │       └── thong-ke.component.ts
    │   │   ├── app.routes.ts
    │   │   ├── app.config.ts
    │   │   └── app.component.ts
    │   ├── assets/
    │   │   └── mock/
    │   │       └── seed.json               # dữ liệu mẫu (tùy chọn)
    │   ├── styles.css
    │   └── main.ts
    ├── angular.json
    └── package.json
```

---

## 7. Cấu hình chọn data source (1 dòng)

`src/app/app.config.ts`
```ts
import { ApplicationConfig } from "@angular/core";
import { provideRouter } from "@angular/router";
import { provideHttpClient } from "@angular/common/http";
import { routes } from "./app.routes";
import { API_SERVICE } from "./services/api.service";
import { LocalApiService } from "./services/local-api.service";
// import { HttpApiService } from "./services/http-api.service";

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(),
    // ⭐ Đổi 1 dòng này khi chuyển sang BE thật:
    { provide: API_SERVICE, useClass: LocalApiService },
    // { provide: API_SERVICE, useClass: HttpApiService },
  ],
};
```

Component inject:
```ts
private api = inject(API_SERVICE);
```

---

## 8. LocalStorage — key & dữ liệu

| Key | Nội dung |
|---|---|
| `kpi.trips` | Mảng `Trip[]` |
| `kpi.overtimes` | Mảng `Overtime[]` |
| `kpi.daily_stats` | Mảng `DailyStat[]` |

- Lần đầu chạy (nếu key chưa có) → có thể nạp từ `assets/mock/seed.json` để có dữ liệu xem thử.
- Muốn xóa sạch dữ liệu: mở DevTools → Application → Local Storage → Clear.

---

## 9. Hướng dẫn chạy

### Cài đặt
```bash
cd frontend
npm install
```

### Chạy dev
```bash
ng serve
```
Mở: `http://localhost:4200`

### Build production (giai đoạn 1 — chỉ FE)
```bash
ng build --configuration production
```
Output: `dist/frontend/browser/`

> Giai đoạn 2 (khi có BE Express): copy thư mục build này vào `backend/public/` và Express sẽ serve luôn.

---

## 10. Thứ tự triển khai (giai đoạn 1)

1. Scaffold Angular project (`ng new frontend`).
2. Tạo models (`trip`, `overtime`, `daily-stat`).
3. Tạo `ApiService` interface + `LocalApiService` + `HttpApiService`.
4. Đăng ký provider trong `app.config.ts`.
5. Làm trang **Thống kê** (`/thong-ke`) trước — chạy với dữ liệu seed.
6. Làm trang **Nhập liệu** (`/nhap-lieu`) — chuyến đi + tăng ca.
7. Làm trang **Nhập KPI** (`/nhap-kpi`) — số lượng công việc + KPI tiền.
8. Test luồng: nhập → lưu localStorage → thống kê tháng cập nhật đúng.
9. (Giai đoạn 2) Dựng BE Express + SQLite, bật `HttpApiService`.

---

## 11. Ghi chú

- Cột **Tổng** trong bảng thống kê là **tổng KPI (tiền)** của ngày.
- Tăng ca lưu theo **ngày** (không gắn với từng chuyến) → khi tổng hợp tháng tránh cộng trùng.
- `localStorage` giới hạn ~5MB — quá đủ cho dữ liệu vài năm của 1 người.
- Xóa cache trình duyệt sẽ mất dữ liệu → giai đoạn 2 chuyển sang SQLite để bền vững.