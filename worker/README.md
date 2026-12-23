# Máy chủ giọng nói của Super Day (`super-day-voice`)

Máy chủ nhỏ trên Cloudflare Workers, gói miễn phí. Super Day gửi bản ghi âm hoặc văn bản tới đây, máy chủ kiểm tra phiên đăng nhập Supabase của Super Day rồi gọi OpenAI. Máy chủ không lưu âm thanh, bản chép hay dữ liệu nào.

Trước ngày 11/12/2026, Super Day mượn máy chủ Render của Super-Content cho việc này. Mã ở đây mang sang từ `server/voice.js` và `server/calendar-voice.js` của Super-Content, giữ nguyên lời nhắc, mô hình và giới hạn, để chất lượng không đổi.

## Năm việc máy chủ làm

| Đường dẫn | Việc |
| --- | --- |
| `POST /api/voice/transcribe` | Chép lời bản ghi (tối đa 8 MB), tiếng Việt |
| `POST /api/voice/polish` | Sửa nhẹ câu chữ bản chép |
| `POST /api/voice/title` với `purpose: "idea"` | Đặt tiêu đề ý tưởng |
| `POST /api/voice/title` với `purpose: "roadmap"` | Tách giai đoạn lộ trình |
| `POST /api/voice/calendar_event` | Đọc lịch trình từ lời nói |
| `POST /api/coach` | Trợ lý phân tích thói quen (23/12/2026): nhận số liệu đã tính, trả báo cáo theo schema; biến `OPENAI_COACH_MODEL`, `OPENAI_COACH_EFFORT` (mặc định `low`) |
| `GET /health` | Kiểm tra máy chủ còn sống |

## Cấu hình

- Giá trị công khai nằm trong `wrangler.toml` (trang được phép gọi, địa chỉ Supabase, khóa công khai Supabase, tên mô hình).
- Ba bí mật trong kho GitHub: `SUPER_DAY_OPENAI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Đăng tự động bằng `.github/workflows/voice-worker.yml` mỗi khi `worker/` thay đổi trên `main`. Địa chỉ máy chủ sau khi đăng được ghi vào trạng thái commit tên `super-day-voice`.

## Kiểm thử

`node --test tests/voice-worker.test.mjs` (giả lập OpenAI và Supabase, không tốn tiền).
