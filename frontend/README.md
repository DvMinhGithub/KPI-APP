# KPI Tracker — Frontend (Giai đoạn 1)

Web app một người dùng để ghi lại công việc hằng ngày và xem thống kê theo tháng:

- **Thống kê** (`/thong-ke`): thẻ tổng hợp KPI, KM, gửi xe, tăng ca, Shopee, lắp đặt PC và bảng chi tiết theo ngày kiểu Excel (cột ngày dính bên trái, đầu bảng và dòng tổng cộng dính khi cuộn).
- **Nhập liệu** (`/nhap-lieu`): thêm, **sửa trực tiếp tại chỗ** và xóa nhiều chuyến đi trong ngày (KM, phụ phí gửi xe, ghi chú), cùng phần nhập tăng ca của ngày (lưu một lần cho mỗi ngày, không gắn với chuyến đi).
- **Nhập KPI** (`/nhap-kpi`): nhập số lượng lắp đặt PC theo 5 mức giá trị đơn, 7 loại công việc/dịch vụ và **ghi chú riêng** của ngày; **Tổng KPI (VNĐ) được tính tự động** = Σ (số lượng × hệ số × 1.000 đ).

Dữ liệu ở giai đoạn 1 được lưu hoàn toàn trong `localStorage` của trình duyệt; không có đăng nhập, không cần backend.

## Công nghệ

- Angular 22.3 (standalone components, signals, zoneless, lazy route), TypeScript 6
- TailwindCSS v4 (cấu hình CSS-first trong `src/styles.css`, plugin `@tailwindcss/postcss`, không cần file config JS)
- Font tự host `@fontsource/be-vietnam-pro` (400/500/600/700)
- Vitest cho unit test

## Cài đặt & chạy

Yêu cầu Node.js 20.19+ hoặc 22.12+ và npm.

```bash
cd frontend
npm install
npm start          # http://localhost:4200
```

Build production:

```bash
npm run build      # kết quả trong dist/frontend/browser/
```

Có thể serve bản build bằng static server có hỗ trợ SPA fallback, ví dụ:

```bash
npx serve -s dist/frontend/browser -l 4300
```

> Các route như `/thong-ke` là route phía client. Khi triển khai thật, cấu hình server trả về `index.html` cho mọi đường dẫn không phải file tĩnh.

Chạy unit test:

```bash
npm test           # chế độ watch
npx ng test --watch=false
```

## Cấu trúc thư mục

```
frontend/
├─ public/                       favicon.svg, tài nguyên tĩnh
├─ src/
│  ├─ assets/mock/seed.json      dữ liệu mẫu (tháng 12/2026)
│  ├─ app/
│  │  ├─ models/                 Trip, Overtime, DailyStat, MonthSummary, MonthStatsResponse
│  │  ├─ services/
│  │  │  ├─ api.service.ts       InjectionToken API_SERVICE + interface ApiService
│  │  │  ├─ local-api.service.ts triển khai bằng localStorage (đang dùng)
│  │  │  ├─ http-api.service.ts  triển khai bằng HttpClient (viết sẵn cho giai đoạn 2)
│  │  │  ├─ toast.service.ts
│  │  │  └─ confirm.service.ts
│  │  ├─ pages/
│  │  │  ├─ thong-ke/            trang thống kê
│  │  │  ├─ nhap-lieu/           nhập chuyến đi + tăng ca
│  │  │  └─ nhap-kpi/            nhập KPI ngày
│  │  ├─ shared/                 icon SVG, toast, confirm dialog
│  │  ├─ utils/                  xử lý ngày giờ & định dạng số
│  │  ├─ app.component.*         shell: sidebar, topbar mobile, bottom nav
│  │  ├─ app.config.ts           providers (đăng ký API_SERVICE)
│  │  └─ app.routes.ts           route + canDeactivate guard
│  └─ styles.css                 Tailwind + design tokens (@theme) + base + keyframes
├─ .postcssrc.json              đăng ký @tailwindcss/postcss
└─ angular.json
```

## Kiến trúc dữ liệu

```
Component  →  API_SERVICE (interface ApiService)
                 ├── LocalApiService   ← đang dùng (localStorage)
                 └── HttpApiService    ← giai đoạn 2 (gọi /api/...)
```

Component **không bao giờ** đọc/ghi trực tiếp `localStorage`, cũng không gọi `HttpClient`. Mọi thao tác dữ liệu đi qua `API_SERVICE`.

### Các phương thức `ApiService`

| Phương thức | Mô tả |
| --- | --- |
| `getTrips(date)` | Danh sách chuyến đi trong ngày, sắp xếp theo thời điểm tạo |
| `addTrip(trip)` | Thêm chuyến đi, trả về bản ghi đã có `id`, `created_at` |
| `updateTrip(id, changes)` | Sửa KM/phụ phí/ghi chú của chuyến đã có (giữ nguyên `id`, `date`, `created_at`) |
| `deleteTrip(id)` | Xóa chuyến đi |
| `getOvertime(date)` | Tăng ca của ngày (`{ date, minutes }`) hoặc `null` |
| `upsertOvertime(date, minutes)` | Lưu tăng ca (0–1440 phút), mỗi ngày một bản ghi |
| `getDailyStat(date)` | KPI của ngày hoặc `null` |
| `upsertDailyStat(stat)` | Lưu/ghi đè số lượng công việc và `note` (ghi chú riêng) của ngày; `kpi_value` luôn được tính lại từ hệ số |
| `getMonthStats(from, to)` | Trả về `{ rows, summary }` cho mọi ngày trong khoảng, kể cả ngày không có dữ liệu |

### Hệ số KPI

Mỗi đơn vị công việc có một hệ số tính theo **nghìn đồng** (hệ số 28 = 28.000 đ). Tổng KPI ngày = Σ (số lượng × hệ số × 1.000 đ), làm tròn đến đồng. Hệ số nằm tại `KPI_COEFFICIENTS` trong `src/app/models/daily-stat.model.ts` — sửa một chỗ là toàn bộ ứng dụng (nhập liệu, thống kê, seed) tự tính lại.

| Công việc | Khóa | Hệ số (nghìn đ) | Thành tiền / đơn vị |
| --- | --- | ---: | ---: |
| Lắp PC <25tr | `pc_lt25` | 28 | 28.000 đ |
| Lắp PC 25–50tr | `pc_25_50` | 35 | 35.000 đ |
| Lắp PC 50–100tr | `pc_50_100` | 42 | 42.000 đ |
| Lắp PC 100–200tr | `pc_100_200` | 49 | 49.000 đ |
| Lắp PC >200tr | `pc_gt200` | 70 | 70.000 đ |
| BH tại nhà khách | `bh_nha_khach` | 21 | 21.000 đ |
| BH tại showroom | `bh_showroom` | 14 | 14.000 đ |
| Bảo dưỡng/nâng cấp | `bao_duong` | 10,5 | 10.500 đ |
| Test sản phẩm | `test_san_pham` | 2,1 | 2.100 đ |
| Đóng hàng Shopee | `dong_hang_shopee` | 0,7 | 700 đ |
| BH đúng hạn 7–10 ngày | `bh_dung_han` | 7 | 7.000 đ |
| Đánh giá Google | `danh_gia_google` | 5 | 5.000 đ |

`kpi_value` là trường dẫn xuất: `LocalApiService` luôn tính lại khi đọc/ghi và bỏ qua `kpi_value` cũ trong `localStorage` hay seed, nên dữ liệu đã lưu trước đây tự khớp công thức mới mà không cần xóa bộ nhớ trình duyệt.

### Khóa `localStorage`

| Khóa | Nội dung |
| --- | --- |
| `kpi.trips` | Mảng `Trip` |
| `kpi.overtimes` | Mảng `Overtime` (mỗi ngày tối đa 1 phần tử) |
| `kpi.daily_stats` | Mảng `DailyStat` (mỗi ngày tối đa 1 phần tử) |
| `kpi.seed.version` | Phiên bản dữ liệu mẫu đã nạp (dùng để tự cập nhật seed cũ) |

### Dữ liệu mẫu (seed)

- File `src/assets/mock/seed.json` chứa dữ liệu tháng 12/2026: 50 chuyến đi, 13 bản ghi tăng ca, 31 bản ghi KPI ngày (01–29/12 khớp bảng tính gốc, riêng 16/12 tính theo hệ số hiện tại là 74.300 đ; 30–31/12 = 0; 18 ngày có KPI, 13 ngày 0 đ) với tổng KPI 1.157.900 đ (tính theo hệ số mới), 920,2 km, 214.000 đ phụ phí, 116 đơn Shopee, 29 máy lắp đặt.
- `LocalApiService` chỉ nạp seed cho những khóa **chưa từng tồn tại**. Khóa đã có — kể cả mảng rỗng `[]` — được giữ nguyên, nên dữ liệu người dùng không bị ghi đè.
- **Tự cập nhật seed cũ:** khóa `kpi.seed.version` ghi phiên bản dữ liệu mẫu đã nạp. Khi phiên bản seed tăng lên (hiện tại là 3), ứng dụng tự thay các bản ghi KPI trong `localStorage` bằng số liệu mới (đủ mọi cột, kể cả ghi chú) mà không cần xóa bộ nhớ: v2 cập nhật 01–15/12, v3 cập nhật 16–31/12; các ngày ngoài phạm vi, chuyến đi và tăng ca được giữ nguyên.
- Muốn xóa toàn bộ dữ liệu và nạp lại seed: mở DevTools → Console:

```js
localStorage.removeItem('kpi.trips');
localStorage.removeItem('kpi.overtimes');
localStorage.removeItem('kpi.daily_stats');
localStorage.removeItem('kpi.seed.version');
location.reload();
```

- Dữ liệu JSON hỏng hoặc sai cấu trúc trong `localStorage` được bỏ qua/chuẩn hóa khi đọc, không làm sập ứng dụng.

## Chuyển sang backend thật (giai đoạn 2)

Mở `src/app/app.config.ts` và đổi một dòng provider:

```ts
// import { LocalApiService } from './services/local-api.service';
import { HttpApiService } from './services/http-api.service';

// { provide: API_SERVICE, useClass: LocalApiService },
{ provide: API_SERVICE, useClass: HttpApiService },
```

`HttpApiService` gọi các endpoint sau (mặc định cùng origin, tiền tố `/api`):

| Method | Endpoint | Body / Query | Trả về |
| --- | --- | --- | --- |
| GET | `/api/trips?date=YYYY-MM-DD` | — | `Trip[]` |
| POST | `/api/trips` | `NewTrip` | `Trip` |
| PUT | `/api/trips/:id` | `TripChanges` (`km`, `extra_fee`, `note`) | `Trip` |
| DELETE | `/api/trips/:id` | — | `204` |
| GET | `/api/overtimes?date=YYYY-MM-DD` | — | `Overtime \| null` |
| PUT | `/api/overtimes` | `{ date, minutes }` | `204` |
| GET | `/api/daily-stats?date=YYYY-MM-DD` | — | `DailyStat \| null` |
| PUT | `/api/daily-stats` | `DailyStat` | `204` |
| GET | `/api/stats/month?from=YYYY-MM-DD&to=YYYY-MM-DD` | — | `MonthStatsResponse` |

Backend cần trả về cùng cấu trúc dữ liệu với các model trong `src/app/models/` và nên tự tính `kpi_value` từ số lượng × hệ số (UI không còn gửi giá trị KPI nhập tay). Nếu API nằm ở origin khác, cấu hình proxy khi dev hoặc `HttpClient` interceptor và bật CORS phía server.

## Hành vi đáng chú ý

- **Trang Thống kê** mặc định lọc từ ngày đầu đến ngày cuối của tháng hiện tại. Nút mũi tên chuyển cả tháng; đổi ngày trực tiếp trên ô "Từ ngày"/"Đến ngày"; nút "Tháng này" quay về tháng hiện tại. Khoảng tối đa 366 ngày — nếu vượt quá, ngày còn lại được tự điều chỉnh và có thông báo. Ngày `from > to` được thu về một ngày.
- Bảng thống kê hiển thị **mọi ngày** trong khoảng đã chọn; ngày không có số liệu hiển thị dấu `·` mờ, số 0 thật vẫn có trong dữ liệu và tổng.
- **Tăng ca** chỉ được lưu một lần cho mỗi ngày (không nhân theo số chuyến). Trong thống kê, tăng ca được cộng đúng một lần cho ngày đó.
- **Nhập liệu**: mỗi chuyến cần số km hợp lệ (0–9.999 km, tối đa 1 chữ số thập phân); phụ phí 0–99.999.999 đ; được phép chuyến 0 km nếu phụ phí > 0. Xóa chuyến có xác nhận ngay trên dòng.
- **Sửa chuyến**: bấm biểu tượng bút chì trên từng chuyến để mở biểu mẫu sửa ngay tại dòng đó (điền sẵn KM, phụ phí đã định dạng, ghi chú; cùng quy tắc kiểm tra như khi thêm). Chỉ sửa một chuyến tại một thời điểm; nếu đang sửa dở mà chuyển sang chuyến khác, đổi ngày hoặc rời trang thì sẽ hỏi xác nhận. Lưu xong danh sách, tổng KM/phụ phí và bảng thống kê được cập nhật ngay.
- Chuyển ngày/rời trang khi còn dữ liệu chưa lưu (form thêm, form sửa hoặc tăng ca) sẽ hỏi xác nhận.
- **Nhập KPI**: không còn ô nhập Tổng KPI tay. Mỗi mục hiển thị hệ số (ví dụ `×28` = 28.000 đ/lần); khi tăng/giảm số lượng, Tổng KPI và bảng diễn giải (số lượng × đơn giá = thành tiền) tự cập nhật. Có ô **Ghi chú riêng** (tối đa 500 ký tự) cho từng ngày, lưu cùng KPI và cũng tính là thay đổi chưa lưu. Form chỉ bật nút "Lưu KPI ngày" khi có thay đổi so với bản đã lưu; có nút "Hoàn tác". Trên mobile có thanh "Lưu KPI" nhanh nổi phía trên thanh điều hướng. Rời trang hoặc đổi ngày khi chưa lưu sẽ hỏi xác nhận.
- Liên kết giữa hai trang nhập mang theo ngày đang chọn qua query `?date=YYYY-MM-DD`.
- **Định dạng**: số theo `vi-VN` (`44.780.000 đ`, `920,2 km`), KPI rút gọn (`44,8 tr`, `1,3 tỷ`), tăng ca đổi ra giờ/phút (`14g 45p`).

## Kiểm thử

- Unit test (Vitest + jsdom): `src/app/utils/*.spec.ts` và `src/app/services/local-api.service.spec.ts` — 24 test cho định dạng số, xử lý ngày, seed + tự cập nhật seed cũ (v2/v3), thêm/sửa/xóa chuyến, upsert tăng ca/KPI kèm ghi chú, tính KPI tự động theo hệ số, tổng hợp tháng và xử lý dữ liệu hỏng.
- Đã kiểm tra thủ công bằng trình duyệt (Chromium): các luồng thêm/sửa/xóa chuyến, lưu tăng ca, lưu KPI, xác nhận rời trang/đổi ngày, lọc tháng/khoảng ngày, cuộn bảng dính cột/đầu/cuối bảng, responsive 360–1728px, không có lỗi console.

## Ghi chú thiết kế

- Bảng màu: sidebar xanh thông đậm, điểm nhấn xanh lime, nền trắng ấm; font Be Vietnam Pro.
- Icon là component SVG nội tuyến (`shared/icon`) — không phụ thuộc thư viện icon ngoài.
- Giao diện viết trực tiếp bằng utility class của Tailwind ngay trong template; `src/styles.css` chỉ chứa `@import 'tailwindcss'`, design tokens trong `@theme static` (màu, bo góc, bóng, font), vài base style và keyframes. Các trường hợp khó biểu diễn bằng utility (nền bảng theo dòng, container query lưới PC, trạng thái `.is-active`) nằm trong file CSS nhỏ cạnh từng trang.
- Ngân sách style trong `angular.json` được nâng lên 16 kB (cảnh báo) / 32 kB (lỗi); bundle CSS thực tế sau khi build khoảng 74 kB thô (~11 kB nén).
