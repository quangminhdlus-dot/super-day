# Câu chuyện buổi sáng của Super Day

Bản biên tập gốc là `Super_Day_Thu_vien_64_cau_chuyen_MASTER.md`. Đặt tệp này cùng thư mục với tài liệu này khi cần nhập lại. Kho mã nguồn công khai bỏ qua tệp bản thảo.

Từ thư mục gốc của dự án, chạy `node scripts/import-daily-stories.mjs` để tạo lệnh SQL nhập 32 câu chuyện địa danh và 32 câu chuyện danh nhân. Chạy lệnh SQL trong trình soạn thảo SQL của Supabase sau khi các tệp trong `supabase/migrations` đã được áp dụng. Tập lệnh kiểm tra đủ mã trước khi xuất SQL. Mỗi lần nhập cập nhật theo mã có sẵn và giữ nguyên thông tin quyền ảnh và trạng thái xuất bản.

Ứng dụng chọn một câu chuyện theo ngày Việt Nam từ các bản ghi đã xuất bản và có ảnh được duyệt. Trước khi đưa một câu chuyện vào lượt hiển thị, kiểm chứng nội dung và ghi địa chỉ ảnh, nguồn gốc, giấy phép và tên tác giả ảnh. Tác giả ảnh và giấy phép được hiển thị bên dưới bài đọc. Khi dịch vụ truy xuất lỗi hoặc chưa có bài đủ điều kiện, ứng dụng dùng ảnh mở đầu có sẵn.
