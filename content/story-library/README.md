# Câu chuyện buổi sáng của Super Day

Bản biên tập gốc là `Super_Day_Thu_vien_64_cau_chuyen_MASTER.md`. Đặt tệp này cùng thư mục với tài liệu này khi cần nhập lại. Kho mã nguồn công khai bỏ qua tệp bản thảo.

Từ thư mục gốc của dự án, chạy `node scripts/import-daily-stories.mjs` để tạo lệnh SQL nhập 32 câu chuyện địa danh và 32 câu chuyện danh nhân. Chạy lệnh SQL trong trình soạn thảo SQL của Supabase sau khi các tệp trong `supabase/migrations` đã được áp dụng. Tập lệnh kiểm tra đủ mã và cập nhật các bản thảo theo mã. Bản đã xuất bản được sửa qua quy trình kiểm chứng. Mọi thay đổi nội dung bản thảo cần được kiểm chứng lại. Thông tin quyền ảnh được giữ riêng.

Ứng dụng chọn theo ngày Việt Nam từ các bản ghi có `publication_status = 'published'`, ngày kiểm chứng nội dung và ngày bắt đầu hiển thị. Khi duyệt một bài mới, đặt `visible_from` sớm nhất vào ngày mai theo giờ Việt Nam để giữ nguyên câu chuyện đang hiển thị hôm nay. Giữ nguyên mã, thứ tự và ngày bắt đầu của các bài đã xuất bản.

Ảnh xuất hiện khi đã duyệt quyền sử dụng và có đủ địa chỉ, nguồn, giấy phép, ghi công. Bài đã kiểm chứng có thể được đọc trên nền trung tính trong lúc chờ ảnh. Khi có lỗi tải, người dùng có thể thử lại hoặc mở lại từ nút **Câu chuyện hôm nay** trên trang **Hôm nay**. Nếu thiết bị đã tải bài của ngày đó, bản văn đã lưu có thể đọc khi mất mạng.
