# Kiến trúc và kiểm chứng

## Thành phần

- **JavaScript, CSS, esbuild:** giao diện nhẹ, ba màn hình tiếng Việt. esbuild đóng gói SDK Supabase chính thức; không phụ thuộc CDN để mở phần tài khoản sau khi PWA đã lưu bộ tệp.
- **Supabase Auth:** email/mật khẩu bằng `signInWithPassword`, thiết lập/đổi mật khẩu bằng `updateUser`, magic link/OTP dự phòng, phiên lâu dài và làm mới token bằng SDK; không có hệ thống mật khẩu tự xây.
- **PostgreSQL và RLS:** tài khoản đã xác minh chỉ đọc dữ liệu của mình. Mọi ghi từ giao diện đi qua RPC `mutate`, lấy UUID từ `auth.uid()` thay vì tin UUID do trình duyệt truyền lên.
- **GitHub Pages:** các tệp tĩnh trong `dist`; tài nguyên tương đối, không cần bộ định tuyến máy chủ.
- **Supabase Cron, Vault, Edge Function, OneSignal:** gửi nhắc phía máy chủ theo múi giờ từng tài khoản, giữ khóa bí mật ngoài mã công khai.

OneSignal Web SDK v16 khởi tạo và gọi `login(userId)` trực tiếp với UUID tài khoản đang đăng nhập. Đăng ký thiết bị không gọi action `identity` và không cần Identity key. Endpoint gửi thử tiếp tục xác minh JWT bằng `auth.getUser`; máy chủ lấy đích gửi từ người dùng đã xác minh, không nhận UUID đích từ client. Cron vẫn kiểm tra secret riêng.

Các URL module và CSS được gắn phiên bản lúc build, kể cả import lồng nhau, để worker cũ không trả mã cũ khi tải lại giao diện mới. Worker mới kích hoạt sau khi cache đủ tệp. Đường dẫn/scope PWA và OneSignal giữ nguyên; không xóa phiên đăng nhập, bản nháp hoặc dữ liệu riêng.

## Dữ liệu

**Ngăn super_day.** Super Day nằm trong dự án Supabase "Cá Nhân" (gpevojdpnpfqamcwbtse), ngăn riêng `super_day`, ngang hàng với các ứng dụng lối sống sau này (ví dụ ngăn `agentleman`). Ngăn `public` để trống. Ứng dụng và Edge Function `reminders` tạo kết nối với `db: { schema: 'super_day' }`; ngăn này phải nằm trong Settings, API, Exposed schemas. Migration `20261213000142_move_to_super_day_schema.sql` chuyển đúng 14 bảng và 14 hàm, giữ RLS, quyền, trigger, và tạo lớp nối tạm trong `public` (view `security_invoker` và hàm chuyển tiếp cùng tên) cho bản ứng dụng cũ còn trong bộ nhớ đệm; lớp nối xóa bằng `supabase/pending/drop_public_bridge.sql`. Quay lại: `supabase/rollback/super_day_back_to_public.sql`. Mọi SQL mới của Super Day ghi tên đầy đủ `super_day.<tên>`. Các bảng `content_*` (Super Content) và `gp_*` (ứng dụng khác) không thuộc Super Day.

`profiles` lưu tên/múi giờ. `days` lưu ghi chép và trạng thái khép ngày. `tasks` lưu công việc trong từng ngày; `slot` chỉ nhận 1–3 và unique `(user_id,date,slot)` bảo vệ giới hạn ngay trong database. Từ P1 đợt 2 (kiểu "1 + 2"), ô 1 là Việc số 1, có cột `if_then` (câu "nếu… thì…", tối đa 1.000 ký tự); ô 2 và 3 là Việc nhỏ hoặc lời nhắc, có cột `remind_time` (giờ nhắc, lưu dạng `HH:mm:00`, thông báo theo giờ này làm ở đợt 5). Hai ràng buộc CHECK giữ đúng chỗ của từng cột. Chuyển ngày giữ Việc số 1 ở ô 1 kèm câu "nếu… thì…", việc nhỏ vào ô 2 hoặc 3 trước và không mang theo giờ nhắc của ngày cũ. `reminder_settings` có ba lịch mặc định 06:00, 13:00, 20:30 theo `Asia/Ho_Chi_Minh`.

Từ P1 đợt 3, `habits` lưu thói quen của màn Nếp sống: `zone` là `slot` (khe đang xây), `foundation` (nền đã có) hoặc `queue` (hàng chờ), `position` là thứ tự trong vùng, `days` là các ngày trong tuần theo ISO (1 là thứ 2, 7 là chủ nhật, không được rỗng), `slot_started_on` là ngày vào khe theo múi giờ của tài khoản. `lifestyle_settings` lưu số khe tối đa (1 đến 3). Hàm nội bộ `apply_lifestyle_mutation` (không mở cho ứng dụng) kiểm số khe ngay trong database, nên hai máy cùng lúc cũng không vượt giới hạn. Hai bảng chỉ có quyền đọc cho chính chủ tài khoản.

Từ đợt A, `habit_logs` lưu lần tích mỗi ngày: khóa chính `(user_id, habit_id, date)`, khóa ngoại `(user_id, habit_id)` tới `habits` nên xóa thói quen thì xóa luôn lần tích. `status` là `full` (bản đầy đủ), `tiny` (bản nhỏ nhất), `missed` (chưa làm) cho thói quen xây, `kept`, `lapsed` cho thói quen bỏ. Ghi qua `mutate` loại `habit-log`; status rỗng là bỏ tích. Tỉ lệ tuần tính ở giao diện (`weekRate` trong `domain.js`), không lưu sẵn, để đổi cách tính không phải sửa dữ liệu. Nhịp sống không còn là mục điều hướng; khối tích nằm trong màn Hôm nay, trang quản lý ở `?view=habits`.

Từ lát 1 hướng A1 (13/12/2026, migration `rhythm_zone_part_of_day`), `zone` có thêm `rhythm` (việc nhẹ trong nhịp: không chiếm khe, không có `slot_started_on`, tích một chạm với status `full` hoặc `kept`). Thêm hai cột `part_of_day` (`morning`, `day`, `evening`, mặc định `day`) và `day_order` (số nguyên không âm, xếp chuỗi trong ngày, thói quen mới mặc định lớn nhất cộng một). Khối Nhịp sống hôm nay dựng từ `rhythmDay` trong `domain.js`: khe có lịch là `focus`, việc nhẹ có lịch là `light`, nền có lịch là `base` (mờ, không tính vào con số), khe hoặc việc nhẹ không đến lịch là `rest`; Hàng chờ không hiện. `weekRate` đếm từ `slot_started_on`, hoặc từ ngày `created_at` nếu không có. Dữ liệu cũ thiếu hai cột được `normalizeData` đoán theo tên trong bộ mẫu.

Từ Hôm nay mới lát 1 (13/12/2026 14:00, migration `habit_difficulty_target`), `habits` có thêm `difficulty` (1 Dễ, 2 Vừa, 3 Khó, có thể rỗng với dữ liệu cũ) và `target_days` (mốc riêng, rỗng thì lấy theo độ khó: 30, 66, 100). `lifestyle_settings.max_hard` (1 đến 3, mặc định 2) là số việc khó tối đa; `max_slots` nay hiểu là số việc khó cộng vừa tối đa. Người dùng thấy ba nhóm: Thói quen rèn luyện là `zone` `slot` (Khó, Vừa) và `rhythm` (Dễ); Nhịp sống là `foundation`; Chờ là `queue`. Đổi độ khó qua ranh Dễ và Vừa thì đổi `zone` bên trong. `slot_started_on` được đặt khi vào `slot` hoặc `rhythm` từ vùng khác, và "Ngày N" là số ngày lịch từ đó cộng một, không đếm lại khi lỡ (`trainingDay` trong `domain.js`). `difficultyOf` lấy cột đã lưu, rồi đoán theo tên mẫu, rồi theo vùng. `apply_lifestyle_mutation` kiểm cả hai giới hạn trong database.

Từ lát 2 (13/12/2026, migration `habit_levels_reviews`), `habits.level_2` là mô tả Mức 2; Mức 1 là `tiny_version`, Mức 3 là `full_version`. `habit_logs.level` (1 đến 3, rỗng với lần tích cũ) đi cùng `status`: Mức 1 lưu `tiny`, Mức 2 và 3 lưu `full`, nên tỉ lệ tuần và dữ liệu cũ không đổi cách tính; database từ chối mức không khớp trạng thái. `logLevel` đọc mức, lần tích cũ suy ra từ trạng thái. `dayPoints` tính điểm trong ngày cho thói quen rèn luyện có lịch (mỗi việc tối đa 3), không lưu. `habit_reviews` khóa chính `(user_id, habit_id, date, kind)`, `kind` là `milestone` hoặc `weekly`, `answers` là bốn số 1 đến 7 hoặc rỗng, `kept` cho Nhịp sống; ghi qua `mutate` loại `habit-review`, xóa thói quen thì xóa theo. Gợi ý sau rà soát tính ở giao diện (`reviewSuggestion`) theo `graduation_score` và `graduation_days_per_week` trong `lifestyle_settings` cũ.

Từ lát A (14/12/2026, migration `habit_scores`), `habit_logs.score` (1 đến 10), `reason_tags` (tối đa 8 chữ ngắn) và `note` (tối đa 500 ký tự) là cách ghi chính cho thói quen rèn luyện. Khi `mutate` loại `habit-log` có `score`, máy chủ tự suy ra `status` (Xây: dưới 5 `missed`, 5 và 6 `tiny`, từ 7 `full`; Bỏ: dưới 5 `lapsed`, từ 5 `kept`), xóa `level`, và từ chối điểm dưới 5 không có lý do lẫn ghi chú. Ghi bằng `status` như cũ (Nhịp sống một chạm) thì xóa điểm. `logScore` đọc điểm, lần tích cũ quy đổi 5, 7, 10, 1. `dayScore` là trung bình trong ngày, `weekSummary` tính tổng kết tuần và gợi ý ở giao diện, không lưu. `habits.graduated_on` ghi ngày chuyển sang Nhịp sống. Đến mốc ghi `habit_reviews` loại `milestone` với `kept` thay cho bốn câu; câu còn giữ của Nhịp sống vẫn là `weekly` với `kept`.

Chuyển việc giữ nguyên dòng ngày cũ và tạo dòng mới, liên kết bằng `previous_task_id` và `chain_id`, tăng `carry_count`. Một dòng chỉ có một lần chuyển tiếp. Khóa ngoại gồm UUID người dùng ngăn liên kết sang tài khoản khác. Từ hai lần chuyển, giao diện mời viết nguyên nhân; không suy đoán cảm xúc hoặc tự gắn nhãn. Không thể xóa dòng đã có hậu duệ để bảo toàn lịch sử.

Từ 13/12/2026 14:00, ba việc ngang nhau: tỉ lệ ở Hành trình là số việc xong trên số việc đã đặt trong khoảng, và một ngày được tô "xong hết việc" khi mọi việc đã đặt trong ngày đều xong. Trước đó, từ P1 đợt 2, tỉ lệ chính ở Hành trình là **số ngày xong Việc số 1 trên số ngày có Việc số 1** trong khoảng; việc nhỏ được báo riêng và không tính vào tỉ lệ chính. Trước đó, báo cáo chia số hoàn thành cho số việc thực tế đã tạo trong khoảng, kể cả kế hoạch ít hơn ba việc. Một việc chuyển ngày là một cam kết được ghi nhận trong từng ngày; các bản cũ chưa hoàn thành vẫn nằm trong tỷ lệ lịch sử. Danh sách chưa hoàn thành trong báo cáo khớp với số cam kết chưa hoàn thành trong khoảng và ghi rõ những việc đã chuyển tiếp. Danh sách gợi ý chuyển sang hôm nay và phần cần chú ý chỉ dùng đầu cuối chưa hoàn thành của chuỗi để không gợi ý lặp cùng việc. Ô “—” là chưa có kế hoạch; `0/2` là đã có hai việc, chưa hoàn thành việc nào. Ghi chép riêng không tạo mẫu số giả.

`mutation_receipts` chống lặp thao tác sau mất kết nối. `notification_jobs` chống gửi trùng theo tài khoản/loại nhắc/ngày địa phương; UUID job được gửi thành `idempotency_key` cho OneSignal. Hai bảng này không có quyền đọc/ghi cho client. Lease cho phép thử lại các lần gửi bị gián đoạn; khung nhắc giới hạn để không gửi nhắc cũ nhiều giờ sau.

## Chuyển động

Ứng dụng vẽ lại cả trang sau mỗi thao tác, nên hiệu ứng không gắn vào phần tử cũ. `src/lib/motion.js` chụp trạng thái trước khi vẽ và so sau khi vẽ để chạy hiệu ứng đúng chỗ vừa đổi; chuyển màn dùng View Transitions (Safari 18 trở lên, Edge 111 trở lên), trình duyệt cũ chỉ đổi màn tức thì. Không lưu gì vào cơ sở dữ liệu. Sắc nền theo buổi đọc giờ theo múi giờ của tài khoản.

## Lưu và đồng bộ

Supabase là nguồn chính. Khi đang đăng nhập, bản chụp và hàng đợi bản nháp được lưu theo khóa riêng chứa UUID tài khoản trong localStorage để không mất thay đổi khi mất mạng. Ghi được tuần tự hóa theo từng tài khoản ở máy chủ. Cùng một thay đổi được gửi lại với cùng mã thao tác nên không áp dụng hai lần.

Với nội dung công việc và ghi chép, client gửi giá trị cũ của trường đang sửa. Nếu giá trị đó đã thay đổi trên thiết bị khác, RPC báo xung đột. Ứng dụng giữ bản nháp và cho chọn dùng thay đổi trên thiết bị, tải lại dữ liệu đã lưu, hoặc xuất JSON trước. Thay đổi trạng thái hoàn thành không tự ghi đè nội dung công việc. Dữ liệu đọc lại khi ứng dụng nhận focus và mỗi phút đang mở; đây là cơ chế đồng bộ giao diện, không phải cơ chế gửi nhắc.

Trên trình duyệt dùng chung, nên đăng xuất sau khi đã đồng bộ. Đăng xuất gỡ liên kết push, đăng xuất phiên hiện tại và xóa bản chụp tài khoản trên thiết bị. Ứng dụng không cho bỏ qua bản nháp còn chờ mà không xử lý. Dữ liệu riêng tư không được lưu vào Service Worker Cache; cache chỉ chứa vỏ ứng dụng và SDK công khai.

Chế độ trải nghiệm dùng một khóa riêng, được gắn nhãn rõ ràng và không sao chép vào tài khoản. Không có phân tích AI hay nội dung nhật ký tự sinh trong tài khoản.

## Kiểm chứng đã chuẩn bị

- `npm test`: kiểm tra các luồng mật khẩu (đăng nhập tài khoản cũ, đổi mật khẩu giữ nguyên dữ liệu, yêu cầu xác thực lại, thông báo lỗi và không lưu mật khẩu), cùng kiểm tra ngày theo múi giờ, giao năm/DST, tuần bắt đầu thứ Hai, năm nhuận, mẫu số thật, chuỗi chuyển ngày, bản vá chờ lưu, URL thông báo trong thư mục con và nội dung thông báo.
- `npm run test:db`: migration chạy trên PostgreSQL; xác minh RLS hai tài khoản, chặn ghi trực tiếp, chặn tài khoản chưa xác minh, giới hạn ba việc, chống sửa chuỗi lịch sử, xung đột, chống lặp thao tác, đếm chuyển, giữ ngày cũ, chặn chuyển việc hoàn thành, múi giờ và chống trùng job. Bản local dùng PGlite; CI dùng PostgreSQL 16 độc lập.
- Kiểm tra trình duyệt: thêm/sửa/đánh dấu, tự động lưu, tải lại, ghi chép trước khi điều hướng, lịch tháng, chuyển việc và giới hạn ba vị trí, cài giờ nhắc, xuất JSON, đường dẫn PWA; kiểm tra tràn ngang ở 320/390/768/1024/1440 px.
- Kiểm tra dependencies bằng npm audit.

Các kiểm tra trên không thay thế thử với email thật, hai thiết bị thật và iPhone nhận OneSignal push. Không tuyên bố hoàn thành tích hợp dịch vụ trước khi có kết quả đó.

## Giới hạn MVP

Không khóa dữ liệu sau khi khép ngày; người dùng vẫn chỉnh sửa lịch sử. Không có cộng đồng, AI tâm lý, danh sách việc phụ hay quản lý mục tiêu dài hạn. Nhật ký tối đa 100.000 ký tự/ngày, tiêu đề việc tối đa 500 ký tự, nguyên nhân trì hoãn tối đa 5.000 ký tự. Khởi động và đăng nhập lần đầu cần mạng. Cache và bản nháp trên trình duyệt phụ thuộc dung lượng/quy tắc lưu trữ của thiết bị; xuất dữ liệu định kỳ nếu cần bản sao riêng.


Tinh giản 14/12/2026: tổng kết tuần và đường cong lối sống nằm ở Hành trình (habits.journeyBlock, domain periodSummary/lifestyleSeries); điểm lối sống là trung bình mọi điểm đã chấm trong khoảng, kể cả thói quen đã đổi vùng. Còn dang dở dùng repeatedUndone (gom theo tên, từ hai ngày trước hôm nay, chưa lần nào xong). Nhịp sống ở Hôm nay dùng hàng vuốt chung (swipe-actions.js).

Bàn phím iPhone (14/12/2026): `src/lib/viewport.js` không chống lại cách Safari đẩy khung nhìn. Khi bàn phím bật, trang giữ mép trên ở 0 và chỉ co mép dưới tới đỉnh bàn phím (`--keyboard-bottom`); chạm vào ô thì cuộn trước để ô nằm trên vùng bàn phím (chiều cao nhớ trong `super-day:keyboard-height`); chỉ chỉnh thêm một lần sau khi bàn phím đứng yên. Đang gõ thì việc chạy ngầm gọi `renderSoon`, không thay ô đang gõ.
