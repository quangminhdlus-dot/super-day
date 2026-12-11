# Bàn giao Super Day

Cập nhật lần cuối: 11/12/2026 (tối).

## Đợt 11/12/2026 (khuya): nút vuốt chỉ biểu tượng, ô tìm ý tưởng thu vào kính lúp
- Nút vuốt chỉ còn biểu tượng (tên đầy đủ vẫn có trong aria-label và title cho đọc màn hình, rê chuột).
- Ô tìm ý tưởng ẩn sau nút kính lúp cạnh dấu cộng, để Ý tưởng và Giai đoạn cùng khung (tiêu đề, ba khu, danh sách). Bấm kính lúp mở ô và bật bàn phím; dấu X đóng và xóa chữ. Giai đoạn chưa có ô tìm (anh chọn).
- Kiểm thử: `npm test` 56/56, `npx playwright test` 64/64. Ảnh ở thư mục dự án `super-day/vuot-ngang-v2/`.

## Đợt 11/12/2026 (tối): vuốt ngang trong Giai đoạn và Ý tưởng

### Đã làm
- Bỏ bút chì và thùng rác trong thẻ Giai đoạn, bỏ menu ba chấm trong thẻ Ý tưởng. Trên điện thoại: vuốt thẻ từ phải sang trái hiện nút (Giai đoạn: Sửa, Xong, Xóa; Ý tưởng: Giai đoạn, Xong, Xóa). Trên máy tính: rê chuột hoặc Tab tới thẻ thì nút hiện ở mép phải. Mã: `src/lib/swipe-actions.js` (dùng chung), `swipeRow` trong `src/lib/workspace.js`.
- Giai đoạn có ba khu Đang làm, Hoàn thành, Xóa (giống Ý tưởng). Trạng thái lưu trong trường `status` của từng giai đoạn trong `workspace_lists.items` (JSONB), không đổi bảng Supabase. Giai đoạn cũ không có `status` được hiểu là Đang làm. Đưa lại từ Hoàn thành hoặc Khôi phục từ Xóa thì về cuối lộ trình. Số 01, 02 chỉ đếm giai đoạn đang làm.
- Xóa giai đoạn không còn hỏi "Xóa mục này?" mà chuyển vào mục Xóa, có nút Hoàn tác 6 giây (thông báo có nút: `toast(message, actions)` trong `src/app.js`).
- Ý tưởng chuyển thành giai đoạn: nút "Giai đoạn" khi vuốt, hoặc "Chuyển thành giai đoạn" trong hộp sửa ý tưởng. Mở hộp "Chuyển thành giai đoạn" điền sẵn để sửa, lưu xong ý tưởng sang Hoàn thành với nhãn "Đã thành giai đoạn" (trường `phaseId`). Hoàn tác bỏ giai đoạn vừa thêm và trả ý tưởng về chỗ cũ.
- Vuốt không giẫm lên kéo đổi thứ tự: giữ yên 0,35 giây mới nhấc thẻ, vuốt ngang trước đó là mở nút; vuốt dọc vẫn cuộn trang.
- Kiểm thử: `npm test` 56/56, `npx playwright test` 64/64 (thêm kiểm thử vuốt, Hoàn tác, khu Hoàn thành, chuyển ý tưởng, rê chuột trên máy tính). Ảnh bằng chứng 390x844 và 1440x900 ở thư mục dự án `super-day/vuot-ngang/`.

### Còn lại
- Anh vuốt thử trên iPhone thật (máy kiểm thử chỉ giả lập cảm ứng bằng Chrome).
- Lỗi nhắc giờ khi tắt màn hình vẫn chưa sửa (việc B0 cũ).

### Lỗi đã gặp
- Bấm nhanh liên tiếp sau khi vuốt từng bị nuốt mất một lần bấm; đã sửa bằng cách chỉ bỏ qua cú bấm "ma" ngay sau cử chỉ, xóa cờ đó khi có lần chạm mới.
- Kiểm thử `reminder-time.spec.mjs` (phần giờ nhắc, không đụng tới) chập chờn một lần khi chạy song song, chạy lại đạt.


## Đợt 11/12/2026: giọng nói của Super Day độc lập với Super-Content

### Đã làm
- Máy chủ giọng nói riêng `super-day-voice` trên Cloudflare Workers (gói miễn phí), mã ở `worker/`. Địa chỉ: https://super-day-voice.quangminh-dlus.workers.dev
- Năm việc giữ nguyên lời nhắc, mô hình OpenAI và giới hạn so với bản ở Super-Content: chép lời, sửa nhẹ câu, tiêu đề ý tưởng, tách giai đoạn, lịch.
- Kiểm tra đăng nhập bằng Supabase `/auth/v1/user` với khóa công khai; chỉ nhận yêu cầu từ trang `https://quangminhdlus-dot.github.io`.
- Đăng tự động bằng `.github/workflows/voice-worker.yml` khi `worker/` đổi trên `main` (hoặc bấm tay ở tab Actions). Địa chỉ ghi vào trạng thái commit tên `super-day-voice`.
- Ba bí mật GitHub: `SUPER_DAY_OPENAI_API_KEY` (khóa OpenAI riêng), `CLOUDFLARE_API_TOKEN` (mẫu Edit Cloudflare Workers, hạn 1 năm: nhớ tạo lại trước khi hết hạn), `CLOUDFLARE_ACCOUNT_ID`.
- Trang Super Day đổi địa chỉ mặc định sang máy chủ mới (`src/app.js`, `scripts/build.mjs`, `.github/workflows/pages.yml`). Biến GitHub `VOICE_API_URL` không còn được dùng.
- Kiểm thử: `tests/voice-worker.test.mjs` (9 kiểm thử máy chủ), `tests/ui/voice-endpoint.spec.mjs` (luồng ghi âm đi đúng địa chỉ mới, không chạm Render, không tràn ngang ở 1440x900 và 390x844).

### Còn lại
- Anh ghi âm thử một lần thật trên iPhone (chép lời thật với OpenAI, chưa ai thử).
- Đo thời gian xử lý thật với bản ghi lớn trên gói miễn phí (giới hạn 10 mili giây xử lý mỗi lượt; chưa thấy dấu hiệu vượt).
- Báo luồng Super-Content gỡ năm lệnh giọng nói của Super Day (lệnh calendar_event chỉ gỡ khi anh đồng ý). Chỉ gỡ sau khi Super Day chạy ổn ít ngày.
- Chưa có SPEC.md và CLAUDE.md trong kho này; tạm coi `docs/KIEN-TRUC.md` là tài liệu gốc.
- Lỗi nhắc giờ khi tắt màn hình vẫn chưa sửa (việc B0 cũ).

### Lỗi đã gặp
- Lần đăng đầu: mã tài khoản Cloudflare sai (lỗi 7003), rồi mã quyền dán sai định dạng (lỗi 6111). Cả hai đã sửa; khi nhờ dán khóa, dặn chỉ chép đúng dãy mã, không kèm lệnh `curl`, dấu cách hay dòng trống.
- Máy chạy Claude (container) bị chặn mạng tới `workers.dev` và Supabase, nên kiểm tra thật phải nhờ anh mở link `/health`.

### Quay về Render nếu cần
Đổi lại ba chỗ địa chỉ mặc định về `https://super-content-ap86.onrender.com` (và `VOICE_API_URL` trong `pages.yml` về `${{ vars.VOICE_API_URL }}`), gộp vào `main`. Super-Content vẫn giữ nguyên các lệnh cũ.
