# SPEC: Super Day, ứng dụng xây dựng lối sống

Nguồn: dự án Business, luồng "Liệt kê thói quen hằng ngày đưa vào Super Day", ngày 12/12/2026, phiên bản 3. Trạng thái: **anh đã duyệt ngày 12/12/2026, 7:21**; bốn điểm vênh anh chốt ngày 12/12/2026, 7:48 (xem Lịch sử thay đổi).

Tài liệu nghiên cứu gốc (nằm trong thư mục dự án Business, `thoi-quen-super-day/`):
- 01 Danh sách thói quen hằng ngày của anh để đưa vào Super Day
- 05 Khoa học hình thành thói quen và Super Day thành trung tâm lối sống (bản anh đồng ý ngày 12/12)

## Mục tiêu và người dùng chính

Super Day nâng cấp từ ứng dụng "ba việc quan trọng mỗi ngày" thành **ứng dụng xây dựng lối sống**: vừa giữ ba việc quan trọng, vừa là một "phòng tập thói quen" giúp người dùng xây thói quen tốt và bỏ thói quen xấu theo năm tháng, có nhắc nhở, có đánh dấu hoàn thành, và đo được thói quen đã tự động đến đâu.

Người dùng chính của bản này là anh Quang Minh, dùng trên iPhone (web app thêm vào Màn hình chính) và trên máy tính Windows (chạy như một ứng dụng). Anh vừa dùng cho bản thân, vừa kiểm chứng quá trình hình thành thói quen để sau này chia sẻ cho cộng đồng.

## Vấn đề và bằng chứng từ nghiên cứu

- Những thói quen anh thấy rất quan trọng nhưng chưa duy trì được: dậy sớm, vận động, học tiếng Anh, thiền tầm nhìn.
- Super Day hiện chỉ có ba ô việc mỗi ngày (khóa ở cơ sở dữ liệu), Lịch không lặp lại, và ba lời nhắc cố định. Không có chỗ cho thói quen lặp lại. Nhập thói quen vào ba ô việc sẽ phá triết lý "ba việc quan trọng".
- Thói quen cần trung vị 59 đến 66 ngày, trung bình 106 đến 154 ngày, dao động 4 đến 335 ngày để thành tự động (Lally 2010; Singh 2024). Lỡ một ngày không làm hỏng quá trình (Lally 2010).
- Tự ghi lại tiến độ giúp đạt mục tiêu, mạnh hơn khi ghi ra thật (Harkin 2016, 138 nghiên cứu).
- Chuỗi ngày liên tục bị đứt, nếu được làm nổi bật, làm người dùng bỏ cuộc nhiều hơn (Silverman và Barasch 2023).
- Bốn câu hỏi đo mức tự động (SRBAI, Gardner 2012) cho kết quả gần trùng bộ đo đầy đủ (tương quan 0,92, hơn 11.000 người).
- Nhắc theo giờ và gắn vào việc sẵn có cho kết quả như nhau (Keller 2021, 192 người, 84 ngày).
- Bắt đầu vào mốc mới (đầu tuần, đầu tháng) tăng động lực (Dai, Milkman, Riis 2014).

## Quyết định đã chốt

| Quyết định | Lý do | Ngày |
| --- | --- | --- |
| Super Day là ứng dụng xây dựng lối sống, trung tâm lối sống của anh | Một nơi duy nhất để rèn thói quen tốt theo năm tháng | 12/12/2026 7:08 |
| Vẫn là web app trên iPhone; trên Windows dùng như một ứng dụng | Chưa làm ứng dụng iOS được; muốn dùng trên máy tính như app | 12/12/2026 6:39 |
| Thói quen chia hai loại: nhắc nhở và đánh dấu hoàn thành | Việc lớn cần tích, việc nhỏ nối chuỗi chỉ cần nhắc | 12/12/2026 6:39 |
| Mô hình ba khe xây, vùng nền đã có, hàng chờ, cùng toàn bộ đề xuất ở tệp 05 | Anh đồng ý đề xuất | 12/12/2026 7:08 |
| Ba khe đầu tiên: nhịp ngủ và dậy; vận động; bỏ điện thoại khỏi phòng ngủ | Anh chọn | 12/12/2026 7:08 |
| Giờ dậy cố định 5:30 | Anh chọn | 12/12/2026 7:08 |
| Thiền tầm nhìn tối Chủ nhật là nghi thức tuần, không chiếm khe | Việc mỗi tuần một lần không thành tự động theo cách hằng ngày | 12/12/2026 7:08 |
| Tiếng Anh vào hàng chờ | Anh để sau | 12/12/2026 7:08 |
| Việc quan trọng trong ngày tách riêng khỏi thói quen | Thói quen như chạy bộ không còn chiếm ô việc quan trọng | 12/12/2026 7:15 |
| Mọi mốc giờ do người dùng tự chọn, không cố định trong ứng dụng | Sau này nhiều người dùng, mỗi người một mốc giờ | 12/12/2026 7:15 |
| Mỗi thói quen có chấm điểm và theo dõi chặt chẽ khi mở ra xem | Anh muốn xem và chấm từng thói quen | 12/12/2026 7:15 |
| Màn Hôm nay theo kiểu "1 + 2": một Việc số 1 bắt buộc, tối đa hai việc nhỏ hoặc lời nhắc | Thực tế chỉ một việc là việc quan trọng thật; không nghiên cứu nào chứng minh con số 3; kế hoạch chi tiết mất tác dụng khi nhiều việc | 12/12/2026 7:21 |
| Ba lời nhắc cũ (sáng, trưa, tối) chuyển thành ba chuỗi nhắc sửa được, lời nhắc đổi sang "Việc số 1" | P1.8 không cho giờ cố định trong mã; giữ song song sẽ gửi hai thông báo gần giờ nhau | 12/12/2026 7:48 |
| P1.10 "1 + 2" thay câu "Màn Hôm nay và ba việc quan trọng giữ nguyên" ở P1.1 | P1.10 là quyết định mới hơn | 12/12/2026 7:48 |
| Trên Windows, cài web app hiện có qua Microsoft Edge, không làm ứng dụng đóng gói riêng | Một mã nguồn cho cả hai máy; Edge nhận thông báo khi đã đóng cửa sổ | 12/12/2026 7:48 |
| Chuỗi nhắc hẹn giờ trước với OneSignal (gửi kèm giờ hẹn) để thông báo đến đúng phút | Máy chủ quét 5 phút một lần nên nhắc có thể trễ đến 5 phút; nhắc Lịch đã dùng cách hẹn trước này | 12/12/2026 7:48 |
| Nhịp sống theo hướng A1 "chia theo buổi, hai tầng sức": giữ khe cho thói quen khó, thêm vùng thứ tư **Việc nhẹ trong nhịp** không chiếm khe; khối Nhịp sống hôm nay chia Sáng, Trong ngày, Tối | Chỉ khe lên Hôm nay nên khe đầy là ngõ cụt; việc đơn giản thành nếp nhanh (khoảng 2 tuần) còn việc khó tính bằng tháng; không nghiên cứu nào đặt con số 3 khe | 13/12/2026 10:09 |
| Chuỗi buổi sáng là các việc nhẹ tích một chạm, thay cho "nhắc, không tích riêng" | Tự theo dõi kèm phản hồi giúp giữ thói quen (Michie 2009, Harkin 2016); anh muốn thấy và đánh giá nhịp mỗi ngày | 13/12/2026 10:09 |
| Màn Hôm nay quay lại **ba việc quan trọng ngang nhau** như ban đầu, thay kiểu "1 + 2" và quyết định bỏ Việc nhỏ ngày 12/12/2026 19:56 | Anh chọn trong trang phác thảo ngày 13/12/2026 (câu 1), không theo đề xuất "việc đầu là Việc số 1" | 13/12/2026 14:00 |
| Dưới ba việc là hai ô **Thói quen rèn luyện** và **Nhịp sống** (máy tính hai cột, điện thoại hai thẻ); quản lý ở trang **Danh sách thói quen** có ô tích: tích là ra Hôm nay để rèn, bỏ tích là về **Chờ** | Anh chọn hướng A hai ô (câu 2) | 13/12/2026 14:00 |
| Mỗi thói quen có độ khó **Dễ, Vừa, Khó**; **không giới hạn** số thói quen rèn cùng lúc (thay dòng 13/12 "tối đa 2 khó, 3 khó cộng vừa"). Thay chặn cứng bằng tín hiệu tải mềm và Trợ lý nhận ra quá tải từ điểm thật | Anh chốt 23/12: tự thấy làm song song được; Dalton và Spiller 2012: nhiều mục tiêu chỉ hại khi cảm thấy khó, không hại khi thấy làm được; Annals Behav Med 2024 (43 nghiên cứu): nhắm nhiều hành vi cùng lúc có hiệu quả | 23/12/2026 |
| Mỗi thói quen có **màn tiến trình riêng**: điểm 7 và 30 ngày, lưới 8 tuần, điểm theo tuần và ngày trong tuần, lý do, ghi chú, kế hoạch (thực hiện P1.9). Chạm tên thói quen đang rèn hay đã thành nếp để mở; việc ở Chờ vẫn mở thẻ | Anh chốt 23/12 | 23/12/2026 |
| **Trợ lý AI** (màn riêng, lối vào ở Hôm nay và Hành trình): số liệu do mã tính, AI chỉ diễn giải và đề xuất có cấu trúc; anh bấm Áp dụng, có Hoàn tác; không tự áp, không tự chạy; anh đồng ý một lần trước khi gửi dữ liệu tới OpenAI qua máy chủ riêng; tối đa 24 lần mỗi giờ và 12 báo cáo mỗi ngày | Anh chốt 23/12; chatbot coaching SMD 0,20 (12 nghiên cứu, 2025); rủi ro nịnh và bịa nên mã tính số và người duyệt | 23/12/2026 |
| **Mốc rèn luyện** Dễ 30, Vừa 66, Khó 100 ngày, đếm theo ngày lịch từ ngày bắt đầu rèn, lỡ một ngày không bị đếm lại; mốc là ngày dừng lại xem xét, không phải vạch đích; được chuyển sang Nhịp sống sớm bất cứ lúc nào | Anh chọn (câu 5); Lally 2010 trung vị 66 ngày, việc khó như tập thể dục lâu hơn | 13/12/2026 14:00 |
| Ba mức làm có điểm (mỗi mức 1 điểm), màn đến mốc hỏi bốn câu mức tự động rồi gợi ý chuyển, rà soát tối Chủ nhật và tích bù hôm qua xây ở lát 2 | Anh chọn (câu 3, câu 7) | 13/12/2026 14:00 |
| Lát 2: thói quen Khó và Vừa tích theo **ba mức** (Mức 1 bản nhỏ nhất, Mức 2 bản vừa, Mức 3 bản đầy đủ, mỗi mức 1 điểm); việc Dễ và "Giữ được" đủ 3 điểm; thanh "x/y điểm · a/b việc" chỉ đếm hôm nay, không cộng dồn; **Tích bù hôm qua**; đến mốc hỏi bốn câu mức tự động rồi để người dùng chọn **Chuyển sang Nhịp sống** hoặc **Rèn tiếp 30 ngày**; **rà soát tuần** mở từ 17 giờ Chủ nhật đến hết thứ Hai | Anh duyệt hướng 13/12/2026 14:00, bảo làm 14:37 | 13/12/2026 14:37 |
| Lát A: thói quen rèn luyện (cả Dễ, Vừa, Khó, kiểu Xây và Bỏ) **chấm điểm 1 đến 10** trên thanh ngang, thay ba mức của lát 2; chạm là chấm, không đặt sẵn nút; dòng nghĩa "1 là không làm, 5 là làm bản nhỏ, 10 là trọn vẹn"; **dưới 5 bắt buộc ghi lý do** (chọn ô có sẵn, viết thêm nếu muốn), từ 5 trở lên không cần | Anh nêu 14/12/2026 5:36, duyệt đề xuất 5:51 (câu 1); Funke 2011, Toepoel 2018 về thanh trượt | 14/12/2026 5:51 |
| Dưới ô Thói quen rèn luyện là link **Danh sách thói quen** thay cho "Thêm thói quen". Trang danh sách có nút **+** (thói quen mới luôn vào Chờ), mục **Chờ** có ô tích và thanh hành động **Chuyển sang rèn luyện** và **Xóa**, rồi mục Đang rèn luyện và Nhịp sống | Anh nêu 14/12/2026 5:36, chọn một trang đủ ba mục (câu 2) | 14/12/2026 5:51 |
| **Nhịp sống** là thói quen đã rèn xong: đến mốc, hoặc anh bấm Đã thành nếp; ghi ngày hoàn thành. Giữ mốc Dễ 30, Vừa 66, Khó 100 và tối đa 2 việc khó (câu 3). Đến mốc chỉ hỏi một câu "Đã thành nếp chưa?" kèm điểm bốn tuần, bỏ bốn câu mức tự động (câu 4). Nhịp sống không chấm điểm hằng ngày, tối Chủ nhật chỉ hỏi còn giữ không (câu 5) | Anh duyệt 14/12/2026 5:51 | 14/12/2026 5:51 |
| **Tổng kết tuần** thay rà soát bốn câu: điểm lối sống, so với tuần trước, số lần đã chấm, điểm từng thói quen có xu hướng, tối đa bốn gợi ý từ điểm và lý do (lý do lặp lại, đi xuống hai tuần, thói quen đi cùng nhau, ngày yếu nhất, sẵn sàng chuyển, bỏ trống). Biểu đồ Lối sống trong Hành trình để lát B | Anh duyệt 14/12/2026 5:51; trang đề xuất https://claude.ai/artifact/JcDJD3oC2FB8tY7gw5Yq2g | 14/12/2026 5:51 |
| **Tinh giản giao diện**: bỏ chữ hướng dẫn thừa (ví dụ "Chạm để chấm", dòng nghĩa dưới thanh điểm, mô tả đầu trang và đầu mục, ghi chú mốc); nút nào thay được bằng biểu tượng thì thay (thanh chọn ở Danh sách thói quen: số đã chọn, dấu + để chuyển sang rèn luyện, thùng rác để xóa; nút thẻ thói quen là chạm vào tên). Biểu tượng luôn có nhãn cho trình đọc màn hình | Anh nêu 14/12/2026 6:43, bảo làm luôn | 14/12/2026 6:43 |
| **Nhịp sống ở Hôm nay chỉ để xem**: không tích, không link Danh sách thói quen; vuốt từ phải sang trái hiện hai nút Rèn lại và Xóa | Anh nêu 14/12/2026 6:43 | 14/12/2026 6:43 |
| **Tổng kết và đường cong lối sống ở Hành trình** (mục Lối sống), theo tuần và theo tháng của thanh chọn khoảng: điểm lối sống (trung bình mọi điểm đã chấm), so với khoảng trước, đường cong 12 tuần hoặc 12 tháng, điểm từng thói quen, gợi ý, Nhịp sống còn giữ chọn một chạm. Hôm nay bỏ thẻ tổng kết tuần. Thay câu "biểu đồ để lát B" ở dòng trên | Anh nêu 14/12/2026 6:43 | 14/12/2026 6:43 |
| **Đường cong Lối sống nhìn dài hạn**: mục Theo tuần thì mỗi điểm là một ngày, vẽ 30 ngày gần nhất để thấy cả tháng vừa qua; mục Theo tháng thì mỗi điểm là một tuần thứ Hai đến Chủ nhật, vẽ 52 tuần gần nhất (khoảng một năm). Đường cong kết thúc ở cuối khoảng đang xem, hoặc hôm nay nếu khoảng chưa hết; bấm ‹ › thì cả đường lùi hay tiến theo. Dải nhạt đánh dấu tuần hay tháng đang xem. Đường nối qua ngày chưa chấm, chấm chỉ ở ngày có điểm. Thay cho dòng "chạy nhỏ hơn mục đang xem một bậc" (17/12/2026 6:09) và "đường cong 12 tuần hoặc 12 tháng" | Anh thấy bản 7 điểm ngắn quá, muốn nhìn được cả tháng và cả năm vừa qua | 17/12/2026 7:52 |
| **Đường cong khi lịch sử còn ngắn**: chưa đủ 30 ngày hay 52 tuần có điểm thì đường cong bắt đầu từ ngày (hay tuần) chấm đầu tiên và trải hết bề ngang, tối thiểu 2 điểm; ít điểm thì ghi nhãn từng điểm. Đủ lịch sử thì giữ đúng 30 ngày và 52 tuần | Anh chọn trên thẻ, sau khi thấy đường cong dồn ở mép phải vì mới chấm từ 14/12 | 17/12/2026 8:13 |
| **Chữ tiêu đề dùng Gelasio** (chữ có chân cùng dáng Georgia, đủ dấu tiếng Việt, đóng gói trong ứng dụng) thay Georgia | Georgia trên Windows thiếu chữ như ố, ầ nên dấu bị tách rời ("Lô´i sô´ng") | 17/12/2026 8:13 |
| **Còn dang dở ở Hành trình** chỉ liệt kê việc ghi đi ghi lại từ hai ngày (trước hôm nay) mà chưa lần nào xong, gom theo tên, kèm số lần và lý do; bỏ mục "Một chút chú ý" vì trùng | Anh nêu 14/12/2026 6:43 | 14/12/2026 6:43 |
| **Màn mở đầu**: mở app là thấy câu chuyện ngay (ảnh, tên, đoạn đầu), chỉ một nút Đọc tiếp; chạm chỗ khác vào thẳng Hôm nay; trong bài đọc, nút ‹ Về Hôm nay. Hôm nay luôn có nút Câu chuyện hôm nay | Anh nêu 14/12/2026 6:43 | 14/12/2026 6:43 |
| **Trải nghiệm chạm và chuyển động**: không đổi chức năng nào; thêm hiệu ứng đúng chỗ vừa đổi (ô việc vừa xong nảy và vẽ dấu tích, thanh tiến độ chạy tới, thanh điểm lướt tới chỗ chạm, núm to lên khi kéo, ô số nảy theo từng nấc, con số đếm nảy), nút bấm lún nhẹ, hai thẻ Thói quen rèn luyện và Nhịp sống có nền trượt, hộp thoại hiện mềm, chuyển màn mờ chéo với vệt chọn trượt, vuốt nhanh mà ngắn vẫn mở thẻ, thanh trên cùng mờ khi cuộn, xong cả ba việc thì nút Khép lại ngày chuyển màu chính, sắc nền đầu trang đổi theo bảy buổi trong ngày theo giờ của tài khoản. Máy bật Giảm chuyển động thì bỏ mọi chuyển dịch | Anh giao 14/12/2026 7:27 (nâng cấp trải nghiệm, tự đề xuất, tự phản biện ba vòng rồi làm luôn) | 14/12/2026 7:27 |
| **Nâng hiệu ứng và độ mượt**: không đổi chức năng hay bố cục. Thêm lò xo (vượt nhẹ rồi lắng) cho nút bấm, thẻ trượt, vuốt thẻ (hộp thoại giữ hiện nhanh 240 ms để chạm ngay không trượt nút); tích một việc có tia sáng nhỏ tỏa ra từ ô tích, xong cả ba việc thì ba thẻ cùng sáng viền vàng; thanh tiến độ và thanh điểm dài ra bằng lò xo; con số vừa đổi trồi lên như mặt số lật; chấm từ 8 điểm có tia sáng ở ô số; chuyển màn trượt theo hướng của thanh điều hướng; vào màn thì từng dòng hiện theo tầng; Hành trình: vòng tỉ lệ quét từ 0 và con số đếm lên, đường cong Lối sống tự vẽ khi cuộn tới, chấm điểm nảy lần lượt, thanh điểm từng thói quen dài ra; quầng sáng đầu trang trôi rất chậm theo màu của buổi; lời mời Đến mốc có vệt sáng lướt qua. Máy bật Giảm chuyển động thì tắt hết. Không thêm thư viện | Anh giao 17/12/2026 10:46 (giờ Việt Nam): muốn mở Super Day thấy "wow" về năng lượng và độ mượt | 17/12/2026 |
| **Âm thanh khi thao tác**: tiếng tổng hợp ngay trong trình duyệt (không tệp âm thanh), chất kalimba và gõ gỗ theo thang ngũ cung: gõ nhẹ khi đổi màn, đổi thẻ, từng nấc khi kéo thanh điểm, vuốt thẻ; hai nốt đi lên khi tích xong một việc, rải chuông khi xong cả ba, hợp âm ấm khi khép ngày trọn vẹn, nốt theo điểm khi lưu điểm (từ 8 có chuông, 10 có chuỗi chuông), ba nốt khi mở Đến mốc, hai nốt đi xuống khi bỏ tích. Không có âm nền. iPhone gạt im lặng thì không kêu, nhạc của ứng dụng khác vẫn chạy. Cài đặt có công tắc Âm thanh, mặc định bật. Rung chỉ chạy ở máy hỗ trợ lệnh rung của web (Android); iPhone và Windows không rung. Khi micro đang ghi âm thì tiếng thao tác im hẳn và nhường phiên âm thanh cho micro (sửa 17/12/2026 13:00, lỗi "AudioSession category is not compatible with audio capture" trên iPhone). Thay cho dòng "Âm thanh khi tích" ở Hướng đã loại | Anh nêu 17/12/2026 11:03, bảo nghiên cứu, làm, gộp và đăng luôn | 17/12/2026 |
| **Chống chạm nhầm thanh điểm**: trên màn cảm ứng chỉ kéo được từ núm tròn (vùng chạm 44 điểm ảnh), và chỉ khi ngón tay đi ngang rõ ràng hoặc giữ yên trên núm khoảng 0,28 giây (núm to lên báo đã nhận). Lướt dọc, kể cả bắt đầu ngay trên thanh hay trên núm, luôn là cuộn trang; chạm vào thanh ngoài núm không làm gì. Chạm ô số mở hàng số 1 đến 10 để chấm bằng một chạm (thay cho kéo, theo WCAG 2.5.7); dưới 5 thì phần lý do hiện ngay trong tấm. Chuột trên máy tính bấm chỗ nào trên thanh cũng chấm; phím mũi tên và phím số giữ nguyên. Thanh mảnh hơn: rãnh 4 điểm ảnh, núm 18 điểm ảnh, ô số chỉ còn con số gọn, chưa chấm thì núm nét đứt ở giữa thanh | Anh nêu 15/12/2026 6:38 (giờ Việt Nam), giao tự nghiên cứu và làm luôn | 15/12/2026 |
| **Kéo sắp xếp Giai đoạn**: giữ vào bất kỳ chỗ nào của dòng (số thứ tự, khoảng trống hay chính tên giai đoạn) khoảng 0,35 giây là nhấc thẻ lên kéo; chạm nhẹ vào tên vẫn mở chi tiết; lướt dọc vẫn là cuộn; giữ rồi thả tại chỗ không mở chi tiết. Chuột kéo được từ cả tên. Không đổi kích thước dòng | Anh báo 17/12/2026 18:21 (giờ Việt Nam): năm dòng cuối tên dài không kéo được, giữ vào thì iPhone hiện "Sao chép" | 17/12/2026 |
| **Câu chuyện hôm nay là trang đọc tràn viền**: mở ra là thấy ảnh tràn hết bề ngang ở trên (vuốt ngang để xem các ảnh khác, có chấm vị trí), bên dưới là nơi chốn, tên, tiêu đề phụ và toàn bộ bài, cuộn xuống để đọc tiếp; bỏ bìa cắt một khúc và nút Đọc tiếp. Nút đóng tròn nổi ở góc trên (tránh tai thỏ), cuối bài có nguồn và nút Vào Hôm nay. Thay cho dòng "Màn mở đầu" ở trên | Anh nêu 15/12/2026 6:38 | 15/12/2026 |

## Hướng đã loại và vì sao

- Kiểu B, chỉ một việc quan trọng và danh sách "Đừng quên" không giới hạn: danh sách không giới hạn dễ phình thành danh sách việc dài.

- Nhập thói quen vào ba ô việc của màn Hôm nay: phá triết lý ba việc quan trọng và không đủ chỗ.
- Hiện chuỗi ngày liên tục kiểu "30 ngày không đứt": chuỗi bị đứt làm người dùng bỏ cuộc (Silverman và Barasch 2023). Thay bằng tỉ lệ tuần.
- Coi "nhắc theo giờ cản việc thành thói quen" (Stawarz 2015): bị thử nghiệm lớn hơn Keller 2021 bác bỏ.
- Đếm một con số ngày cố định (21 ngày hay 66 ngày) làm vạch đích: mỗi người khác nhau rất nhiều; thay bằng đo mức tự động. Mốc 30, 66, 100 ngày (13/12/2026) chỉ là ngày dừng lại xem xét, không phải vạch đích.
- Việc đầu tiên trong ba việc là Việc số 1 bắt buộc (đề xuất ngày 13/12/2026): anh chọn ba việc ngang nhau.
- Rung khi chạm trên iPhone (14/12/2026): web không có lệnh rung trên iPhone; mẹo dùng công tắc ẩn đã bị Apple chặn từ iOS 26.5, máy tính Windows không rung. Không làm.
- Vuốt trái phải để đổi giữa Thói quen rèn luyện và Nhịp sống, hoặc giữa hôm nay và hôm qua (14/12/2026): đụng với kéo thanh điểm và vuốt thẻ Nhịp sống, dễ chạm nhầm. Thay bằng nền trượt khi chạm thẻ.
- Mốc chuỗi ngày (streak) có hiệu ứng ăn mừng (17/12/2026): vênh với quyết định không làm nổi chuỗi ngày liên tục (Silverman và Barasch 2023). Thay bằng hiệu ứng ở lời mời Đến mốc, là mốc rèn luyện không bị đứt khi lỡ một ngày.
- Thêm thư viện chuyển động như GSAP, Motion hay Lottie (17/12/2026): trình duyệt đã có sẵn đủ (Web Animations, View Transitions, đường lò xo linear()), thư viện chỉ làm ứng dụng nặng thêm 20 đến 70 KB mà không thêm được hiệu ứng nào trong danh sách.
- Âm thanh khi tích (14/12/2026): iPhone thường để im lặng, nghe nhiều lần trong ngày dễ phiền. Đã đổi 17/12/2026 11:03: anh muốn có âm thanh khi thao tác; giữ tiếng ngắn, nhỏ, tôn trọng gạt im lặng và có công tắc tắt.
- Thanh điểm chỉ kéo được sau khi giữ lâu, chạm ở đâu cũng được (15/12/2026): mỗi ngày chấm nhiều thói quen nên lần nào cũng phải chờ là chậm; giữ lâu trên iPhone dễ bật kính lúp chọn chữ; thao tác ẩn khó đoán. Giữ lại một phần: giữ yên trên núm là một cách bắt đầu kéo.
- Thanh điểm chỉ chấm khi chạm nhẹ (bỏ kéo) (15/12/2026): trình duyệt tự bỏ cú chạm khi đang cuộn, nhưng một cú chạm lỡ tay lúc đọc vẫn đổi điểm, đúng điều anh không muốn.
- Mười nút số nằm ngang thay cho thanh (15/12/2026): mười nút đủ vùng chạm 44 điểm ảnh cần khoảng 440 điểm ảnh, không vừa màn 320 và không mảnh như anh muốn; hàng số chỉ dùng trong tấm chấm điểm.
- Hỏi lại hoặc hiện nút Hoàn tác sau mỗi lần đổi điểm (15/12/2026): thêm một bước cho mọi lần chấm đúng, trong khi gốc rễ là thanh nhận nhầm cú lướt.

## Câu chuyện người dùng theo ưu tiên

### P1, bắt buộc cho bản đầu

**Sửa ngày 13/12/2026 14:00 (anh chốt, đè lên P1.1 và P1.10 bên dưới khi vênh):** màn Hôm nay có ba việc quan trọng ngang nhau, rồi hai ô Thói quen rèn luyện và Nhịp sống. Bốn vùng cũ vẫn giữ trong cơ sở dữ liệu nhưng người dùng chỉ thấy ba nhóm: Thói quen rèn luyện (khe và việc nhẹ cũ, gồm việc Khó, Vừa, Dễ đang rèn), Nhịp sống (Nền đã có cũ) và Chờ (Hàng chờ cũ). Thói quen Khó và Vừa nằm ở vùng khe, thói quen Dễ đang rèn nằm ở vùng việc nhẹ, nên dữ liệu cũ không phải chuyển chỗ. "Số khe tối đa" nay gọi là "Khó và vừa tối đa". Mỗi dòng rèn luyện hiện chữ độ khó và "Ngày N/mốc". Bước hai của tự tạo hỏi độ khó và "Rèn ngay hôm nay" hay "Để chờ".
- Ca nghiệm thu: Khi đã có 2 việc khó đang rèn thì ô tích của việc khó thứ ba ở mục Chờ bị khóa, kèm dòng giải thích; việc dễ vẫn tích được.
- Ca nghiệm thu: Thói quen Khó bắt đầu rèn ngày 1/12 thì ngày 14/12 hiện "Ngày 14/100", kể cả khi có ngày lỡ ở giữa.
- Ca nghiệm thu: Hành trình tính tỉ lệ trên cả ba việc; ngày được tô "xong hết việc" khi mọi việc đã đặt trong ngày đều xong.

**Lát A, xây ngày 14/12/2026 (đè lên đoạn Lát 2 bên dưới và P1.3, P1.6, P1.7 khi vênh):**
- Chấm điểm: mỗi thói quen rèn luyện có thanh 1 đến 10 và ô số bên phải. Chưa chấm thì thanh hiện mười vạch xám, ô số ghi "Chạm để chấm". Chạm hoặc kéo trên thanh để chấm; phím mũi tên và phím số cũng chấm được. Từ 5 trở lên lưu ngay. Dưới 5 mở tấm "Điều gì cản trở hôm nay?" với tám ô lý do (Thiếu thời gian, Mệt hay thiếu ngủ, Quên, Lịch thay đổi, Ốm hay đau, Không muốn làm, Đi xa, Khác), ô viết thêm và dòng không bắt buộc "Lần sau gặp lại điều này, mình sẽ…"; chưa có lý do thì không lưu được, hủy thì không lưu. Chạm ô số để ghi chú hoặc Bỏ chấm.
- Trạng thái suy ra từ điểm để tỉ lệ tuần và nhắc nhở cũ vẫn đúng: kiểu Xây dưới 5 là chưa làm, 5 và 6 là bản nhỏ, từ 7 là đủ; kiểu Bỏ dưới 5 là lỡ, từ 5 là giữ được. Lần tích cũ quy đổi theo dòng nghĩa: Mức 1 hoặc Nhỏ thành 5, Mức 2 thành 7, Mức 3 hoặc Đủ hoặc Giữ thành 10, Lỡ hoặc Chưa thành 1 (trang đề xuất ghi 3, 6, 9; đổi để khớp dòng nghĩa "5 là làm bản nhỏ").
- Điểm hôm nay là trung bình các thói quen rèn luyện có lịch hôm nay đã chấm, kèm "a/b đã chấm"; không cộng dồn. Tích bù hôm qua đổi tên thành Chấm bù hôm qua.
- Danh sách thói quen, Đến mốc, Tổng kết tuần: theo bốn dòng Lát A trong bảng quyết định. Tổng kết tuần hiện từ 17 giờ Chủ nhật đến hết thứ Hai, ghi câu còn giữ vào ngày Chủ nhật. Gợi ý "đi cùng nhau" luôn ghi rõ là chưa chắc là nguyên nhân.
- Ca nghiệm thu: Khi chấm Vận động 3 điểm mà chưa chọn lý do thì bấm Lưu điểm 3 hiện lời nhắc và không lưu; chọn Thiếu thời gian thì lưu, dưới thẻ hiện "Lý do: Thiếu thời gian".
- Ca nghiệm thu: Khi tích ba thói quen trong Chờ (hai khó, một dễ) lúc đã có một việc khó đang rèn thì bấm Chuyển sang rèn luyện chuyển được hai, và hỏi có bắt đầu việc khó thứ ba bằng bản Vừa không.
- Ca nghiệm thu: Khi một thói quen có lý do "Thiếu thời gian" ba lần trong tuần thì Tổng kết tuần hiện gợi ý nêu đúng lý do và các thứ trong tuần.

**Lát 2, xây ngày 13/12/2026 (đè lên P1.3, P1.6, P1.7 khi vênh):**
- Ba mức: thẻ thói quen có thêm ô "Phiên bản vừa" (Mức 2). Ở Hôm nay, thói quen Khó và Vừa kiểu xây có ba nút Mức 1, Mức 2, Mức 3, mỗi nút ghi mức đó là gì; chạm lại nút đang sáng thì bỏ tích. Nút "Chưa" bỏ đi, không tích là chưa làm. Lần tích cũ: Đủ hiểu là Mức 3, Nhỏ là Mức 1. Tỉ lệ tuần đếm mọi ngày từ Mức 1 trở lên.
- Tích bù hôm qua: nút ở cuối ô Thói quen rèn luyện đổi ô sang ngày hôm qua, có dòng báo và nút Về hôm nay.
- Đến mốc: dòng "Đã đến mốc N ngày" dưới thói quen; mở ra bốn câu mức tự động, rồi người dùng chọn Chuyển sang Nhịp sống hoặc Rèn tiếp 30 ngày (mốc nâng thành ngày hiện tại cộng 30). Không bao giờ tự chuyển.
- Rà soát tuần: thẻ "Rà soát tuần" hiện ở Hôm nay từ 17 giờ Chủ nhật đến hết thứ Hai, ghi vào ngày Chủ nhật. Thói quen Khó và Vừa trả lời bốn câu; việc ở Nhịp sống trả lời "tuần này còn giữ không"; thói quen Dễ không cần chấm. Sau khi lưu, thẻ hiện gợi ý: rèn luyện có điểm tự động từ ngưỡng (mặc định 5,5) hai tuần liền và tỉ lệ 4 tuần từ ngưỡng (mặc định 5 trên 7) thì gợi ý Sang Nhịp sống; Nhịp sống hai tuần liền chưa giữ thì gợi ý Rèn lại. Thiền tầm nhìn có ô tích và biểu đồ mức tự động theo tuần chưa làm (để màn chi tiết P1.9).
- Ca nghiệm thu: Khi tích Mức 2 cho Vận động thì thanh điểm cộng 2; chạm lại thì về 0.
- Ca nghiệm thu: Khi đến mốc và chọn Rèn tiếp 30 ngày ở ngày 101 thì dòng ngày đổi thành "Ngày 101/131", thói quen vẫn ở rèn luyện.

**P1.1. Nhịp sống nằm trong màn Hôm nay, quản lý bốn vùng ở trang riêng.** (anh chốt 12/12/2026 18:14, thay cho "màn hình Nếp sống có ba vùng" là một mục điều hướng riêng; sửa 13/12/2026 10:09 theo hướng A1: ba vùng thành bốn vùng)
Màn Hôm nay có khối **Nhịp sống hôm nay** ngay dưới Việc số 1 (xem P1.10). Bốn vùng nằm ở trang **Quản lý nhịp sống**, mở từ nút trong khối, không có mục riêng trên thanh điều hướng:
- **Khe đang xây** (nổi bật, tối đa số khe đã chọn): thói quen khó, cần vài tháng, có phiên bản nhỏ nhất.
- **Việc nhẹ trong nhịp** (vùng mới 13/12/2026): việc nhỏ gắn vào một buổi, chỉ cần nhớ là làm được, không chiếm khe, tích một chạm. Quá 8 việc nhẹ trong một ngày thì khối nhắc nhẹ là nhịp đang dày, không chặn.
- **Nền đã có**: đã thành nếp, hiện mờ trong Hôm nay để thấy trọn nhịp.
- **Hàng chờ**: không hiện ở Hôm nay.
Mỗi thói quen có **buổi** (Sáng, Trong ngày, Tối) và **thứ tự trong ngày** để xếp thành chuỗi. Thêm bằng bộ mẫu xếp theo buổi, dựng từ danh sách ở mục "Dữ liệu khởi tạo", hoặc tự tạo qua ba bước. Bước hai hỏi "việc này nhẹ hay khó": nhẹ thì vào nhịp ngay, khó thì vào khe (khe đầy thì khóa lựa chọn này và gợi ý bắt đầu bằng việc nhẹ), hoặc để sau. Tín hiệu "sau khi… thì tôi…" luôn bắt buộc; phiên bản nhỏ nhất chỉ bắt buộc với thói quen khó. Việc trong Hàng chờ đưa vào nhịp được ngay từ hộp Thêm vào nhịp sống.
- Ca nghiệm thu (13/12/2026): Khi khe đã đủ thì vẫn thêm được việc nhẹ vào nhịp, việc đó hiện ngay trong khối Nhịp sống hôm nay đúng buổi.
- Ca nghiệm thu: Khi bấm "Thêm cả bộ mẫu" lúc chưa có thói quen nào thì ba thói quen vào khe, ba việc nhẹ của chuỗi buổi sáng vào nhịp, hai thói quen vào Nền đã có, bốn thói quen vào Hàng chờ, và tất cả trừ Hàng chờ hiện ngay trong khối Nhịp sống hôm nay đúng buổi; bấm lần nữa không thêm trùng (sửa 13/12/2026, trước là chín mẫu). Màn Hôm nay đổi theo kiểu "1 + 2" ở P1.10 (anh chốt 12/12/2026 7:48, thay cho câu cũ "Màn Hôm nay và ba việc quan trọng giữ nguyên").
- Ca nghiệm thu: Khi khe đang xây đã đủ số khe tối đa thì nút đưa thói quen từ hàng chờ vào khe bị khóa, kèm dòng giải thích.
- Ca nghiệm thu: Số khe tối đa mặc định là 3, chỉnh được trong Cài đặt thành 2.

**P1.2. Thẻ thói quen có năm ô.**
Mỗi thói quen có: tín hiệu ("sau khi… thì tôi…" hoặc giờ cố định), phiên bản đầy đủ, phiên bản nhỏ nhất cho ngày tệ, niềm vui ngay lúc làm, lý do sâu. Thói quen có hai kiểu: **xây** (làm một việc) và **bỏ** (không làm một việc). Thói quen có lịch theo ngày trong tuần.
- Ca nghiệm thu: Khi tạo thói quen vận động chọn thứ 2 đến thứ 6 thì thứ 7 và Chủ nhật thói quen đó không hiện để tích.

**P1.3. Tích hoàn thành mỗi ngày.**
Mỗi thói quen trong khe có ba lựa chọn trong ngày: làm bản đầy đủ, làm bản nhỏ nhất, chưa làm. Thói quen kiểu bỏ có lựa chọn "giữ được hôm nay".
- Ca nghiệm thu: Khi chọn "làm bản nhỏ nhất" thì ngày đó vẫn được tính là đạt trong tỉ lệ tuần.

**P1.4. Tỉ lệ tuần thay cho chuỗi ngày, và xử lý ngày lỡ.**
Mỗi thói quen hiện tỉ lệ tuần, ví dụ 5 trên 7 (tính trên số ngày có lịch). Không dùng màu đỏ hay lời trách khi lỡ.
- Ca nghiệm thu: Khi hôm qua thói quen bị lỡ thì hôm nay thẻ hiện câu hỏi "Hôm qua điều gì cản trở?" với ô ghi ngắn và ô viết câu "nếu… thì…" mới; đồng thời gợi ý làm bản nhỏ nhất hôm nay.

**P1.5. Nhắc nhở theo chuỗi.**
Một thông báo có thể chứa cả một chuỗi việc. Người dùng đặt giờ, ngày trong tuần và nội dung chuỗi. Dùng hệ thống thông báo OneSignal đang có.
- Ca nghiệm thu: Khi chuỗi buổi sáng đặt 5:30 thì đúng 5:30 điện thoại nhận một thông báo liệt kê cả chuỗi, kể cả khi màn hình đang tắt.
- Ba lời nhắc cũ (sáng, trưa, tối) chuyển thành ba chuỗi nhắc sửa được, lời nhắc đổi sang "Việc số 1" (anh chốt 12/12/2026 7:48).
- Chuỗi nhắc được hẹn giờ trước với OneSignal để thông báo đến đúng phút, giống cách nhắc Lịch đang làm (anh chốt 12/12/2026 7:48).
- Lưu ý từ HANDOVER.md: lỗi "nhắc giờ khi tắt màn hình" (việc B0) chưa có bằng chứng đã sửa. Kiểm ngày 12/12/2026 cho thấy phía máy chủ gửi đúng giờ; anh đang tự theo dõi trên iPhone thật và sẽ báo lại. Nếu còn lỗi thì làm đợt 1 của kế hoạch P1 trước khi nghiệm thu P1.5.

**P1.6. Nghi thức tối Chủ nhật.**
Tối Chủ nhật có một nhắc nhở mở nghi thức gồm hai phần: thiền tầm nhìn đầy đủ (có ô tích) và rà soát tuần khoảng 5 phút. Phần rà soát hỏi 4 câu mức tự động cho mỗi thói quen đang trong khe, mỗi câu chấm từ 1 (hoàn toàn không đồng ý) đến 7 (hoàn toàn đồng ý):
1. Việc này là việc tôi làm một cách tự động.
2. Việc này là việc tôi làm mà không cần cố nhớ.
3. Việc này là việc tôi làm mà không cần suy nghĩ.
4. Việc này là việc tôi bắt đầu làm trước khi kịp nhận ra mình đang làm.
- Ca nghiệm thu: Khi đã có từ 2 tuần trả lời thì mỗi thói quen có biểu đồ đường mức tự động theo tuần, cạnh tỉ lệ tuần.

**P1.7. Tốt nghiệp và mở khe.**
Ứng dụng đề xuất tốt nghiệp khi đủ hai điều kiện: điểm trung bình 4 câu từ 5,5 trở lên trong 2 tuần liên tiếp, và tỉ lệ từ 5 trên 7 trở lên trong 4 tuần gần nhất. Hai ngưỡng này là ngưỡng khởi điểm, chỉnh được trong Cài đặt. Người dùng xác nhận thì thói quen chuyển sang Nền đã có và tắt nhắc. Khe trống thì ứng dụng mời đưa thói quen đầu hàng chờ vào, với ngày bắt đầu mặc định là thứ Hai kế tiếp hoặc ngày đầu tháng (người dùng chọn).
- Ca nghiệm thu: Khi thói quen đạt đủ hai ngưỡng thì rà soát tuần hiện đề xuất tốt nghiệp, không tự chuyển khi chưa xác nhận.

**P1.8. Mốc giờ do người dùng chọn.**
Không có giờ nào cố định trong mã. Mỗi thói quen, mỗi chuỗi nhắc và nghi thức tuần đều có giờ và ngày do người dùng đặt, sửa được bất cứ lúc nào. Lần đầu dùng, ứng dụng hỏi giờ dậy, rồi gợi ý các mốc khác tính từ giờ dậy: giờ lên giường sớm hơn giờ dậy 7 tiếng 30 phút, mốc điện thoại ra khỏi phòng sớm hơn giờ lên giường 45 phút. Người dùng chấp nhận hoặc sửa từng mốc.
- Ca nghiệm thu: Khi người dùng đổi giờ dậy từ 5:30 sang 6:00 thì ứng dụng hỏi có muốn dời các mốc gợi ý theo không, và không tự dời khi chưa được đồng ý.

**P1.9. Màn chi tiết thói quen có chấm điểm.**
Mở một thói quen thì thấy:
1. Điểm làm: tỉ lệ tuần này và biểu đồ cột 6 tuần gần nhất.
2. Điểm tự động: điểm trung bình 4 câu hỏi (1 đến 7) và đường cong theo tuần, có vạch ngưỡng tốt nghiệp.
3. Số đo riêng của thói quen, không bắt buộc: người dùng chọn một con số để ghi khi tích, ví dụ giờ rời giường thật, số phút tập, nhịp tim cuối buổi. Màn chi tiết hiện trung bình tuần của con số đó.
4. Nhãn mức thành nếp theo điểm tự động: dưới 3 là "Đang khởi động", từ 3 đến dưới 5,5 là "Đang hình thành", từ 5,5 là "Gần thành nếp". Ngưỡng nhãn là đề xuất, chỉnh được.
5. Ngày thứ mấy kể từ khi vào khe, so với mốc kiểm tra 66 ngày.
6. Danh sách trở ngại đã ghi và câu "nếu… thì…" tương ứng.
- Ca nghiệm thu: Khi thói quen "Dậy" có số đo "giờ rời giường thật" và tuần đã ghi 5:32, 5:40, 5:30 thì màn chi tiết hiện trung bình 5:34.

**P1.10. Sắp xếp lại màn Hôm nay theo kiểu A "1 + 2".** (anh chốt 12/12/2026 7:21; bản phác ở dự án Business, thư mục `super-day/phac/`)
- Kiểu A, "1 + 2" (đã chốt): ô thứ nhất là **Việc số 1**, bắt buộc, có ô câu "nếu… thì…". Hai ô còn lại là **Việc nhỏ hoặc lời nhắc**, không bắt buộc, mỗi ô có thể gắn giờ nhắc. Dùng lại cột `slot` 1 đến 3 sẵn có, không cần đổi giới hạn trong cơ sở dữ liệu. Báo cáo tuần, tháng tính tỉ lệ thành công chính theo Việc số 1.
- Giữa Việc số 1 và hai việc nhỏ là khối **Nhịp sống hôm nay**, hiện các thói quen trong khe có lịch hôm nay để tích một chạm (Đủ, Nhỏ, Chưa; thói quen kiểu bỏ thì Giữ, Lỡ), bấm lại lựa chọn đang chọn để bỏ tích, và hiện tỉ lệ tuần ngay dưới tên thói quen. Thanh điều hướng có bốn mục: Hôm nay, Hành trình, Giai đoạn, Ý tưởng (anh chốt 12/12/2026 18:14, thay cho năm mục có Nếp sống).
- Sửa ngày 12/12/2026 19:56 (anh chốt): màn Hôm nay bỏ phần **Việc nhỏ hoặc lời nhắc**; chỉ còn Việc số 1 và khối Nhịp sống hôm nay. Việc nhỏ đã có sẵn trong ngày vẫn hiện dưới nhãn "Việc nhỏ còn lại" để không mất dữ liệu; ngày cũ mở từ Hành trình vẫn hiện đủ ô 2 và 3.
- Sửa ngày 13/12/2026 10:09 (anh chốt hướng A1): khối Nhịp sống hôm nay **chia theo buổi Sáng, Trong ngày, Tối**, trong mỗi buổi xếp theo thứ tự trong ngày. Thói quen trong khe có lịch hôm nay vẫn tích Đủ, Nhỏ, Chưa (hoặc Giữ, Lỡ). Việc nhẹ có lịch hôm nay tích một chạm. Nền đã có hiện chữ mờ, tích nếu muốn, không tính vào con số. Thói quen trong khe hoặc việc nhẹ không đến lịch hiện dòng xám "Nghỉ hôm nay". Con số "x/y đã làm" chỉ đếm khe và việc nhẹ có lịch hôm nay. Nút "?" cạnh tiêu đề mở lời giải thích vì sao hiện, vì sao ẩn. Tỉ lệ tuần chỉ đếm từ ngày thói quen vào khe, hoặc từ ngày tạo với việc nhẹ.
- Để lát sau (chưa xây, cần anh duyệt tiếp): lát 2 gồm cách hiện ngày lỡ không nhấn chuỗi đứt, mục tiêu tuần có ngày dự phòng, rà soát tối Chủ nhật có bốn câu đo mức tự động, tốt nghiệp sang Nền, bảng `habit_reviews`; lát 3 là chuỗi nhắc đúng giờ.
- Ca nghiệm thu: Khi đã có việc cũ trong ô 2 và 3 từ trước khi nâng cấp thì dữ liệu cũ vẫn hiện đúng, không mất.
- Ca nghiệm thu: Bốn mục điều hướng và khối Nhịp sống hôm nay không tràn ở chiều ngang 320 điểm ảnh với cả ba cỡ chữ.

**P1.11. Dùng như ứng dụng trên Windows và nhận thông báo trên cả hai máy.**
- Ca nghiệm thu: Trên Windows, cài Super Day từ trình duyệt, ứng dụng có biểu tượng trong menu Start, mở trong cửa sổ riêng, bố cục dùng tốt ở 1366 và 1920 điểm ảnh chiều ngang.
- Ca nghiệm thu: Thông báo nhắc nhở đến được trên Windows khi đã đóng cửa sổ ứng dụng, và trên iPhone khi màn hình tắt. Có hướng dẫn cài và bật thông báo trong ứng dụng, viết tiếng Việt, đúng tên nút.

### P2

- **P2.1. Vùng Nền đã có theo dõi nhẹ:** mỗi tuần hỏi một lần "Tuần này thói quen này còn giữ không?"; nếu trả lời không trong 2 tuần liền thì đề xuất đưa lại vào khe. Ca nghiệm thu: Khi trả lời "không" 2 tuần liền thì rà soát tuần hiện đề xuất đưa lại vào khe.
- **P2.2. Giảm nhắc dần:** khi điểm mức tự động vượt 4 thì đề xuất giảm tần suất nhắc. Ca nghiệm thu: đề xuất hiện ở rà soát tuần, người dùng chọn giữ hoặc giảm.
- **P2.3. Câu neo tầm nhìn** ở đầu màn Hôm nay (người dùng tự viết), dùng cho lúc xỏ dép, đi giày, không có thông báo.
- **P2.4. Xuất dữ liệu JSON** gồm cả thói quen, nhật ký tích, câu trả lời rà soát và điểm mức tự động, để anh dùng làm dữ liệu kiểm chứng và chia sẻ.

### P3

- Gửi tóm tắt tuần cho một người được chọn hoặc cho Claude để nhận xét.
- Tự lấy số bước, giấc ngủ từ Apple Health.
- Phiên bản "Phòng tập thói quen 66 ngày" cho hội viên Champion.

## Nội dung và dữ liệu cần có

### Dữ liệu khởi tạo cho tài khoản của anh

**Khe 1. Nhịp ngủ và dậy (kiểu xây, 7 ngày).**
- Tín hiệu: báo thức 5:30.
- Phiên bản đầy đủ: rời giường trong 15 phút sau 5:30, và tắt đèn lên giường lúc 21:45 đến 22:00 (cách giờ dậy khoảng 7 tiếng 30 phút đến 7 tiếng 45 phút, để ngủ thật khoảng 7 tiếng).
- Phiên bản nhỏ nhất: dù đêm trước ngủ muộn vẫn rời giường lúc 5:30, bù bằng giấc trưa ngắn.
- Chuỗi buổi sáng gắn vào giờ dậy (sửa 13/12/2026: mỗi bước là việc nhẹ trong nhịp, tích một chạm, thay cho "nhắc, không tích riêng"): cốc nước ấm 300 đến 500 ml, ra chỗ có ánh sáng, Hơi thở tỏa sáng khoảng 5 phút, thiền tầm nhìn 13 phút, chọn việc số 1.
- Lưu ý nội dung: lúc 5:30 mùa đông trời còn tối, nên bước ánh sáng ghi là "bật đèn sáng ngay khi dậy, ra ánh sáng tự nhiên khi trời sáng". Đây là gợi ý của em, chưa kiểm nghiên cứu riêng cho đèn trong nhà.
- Lý do sâu: anh tự viết.

**Khe 2. Vận động (kiểu xây, thứ 2 đến thứ 6, 30 phút).**
- Thứ 2, 4, 6: chạy chậm đều (5 phút đi nhanh, 22 phút chạy ở 132 đến 150 nhịp mỗi phút, 3 phút thả lỏng), hoặc đi bộ quy đổi khoảng 50 phút.
- Thứ 3, 5: cơ bắp 6 bài (ngồi xổm, chùng chân, hít đất, kéo dây, nâng hông, plank), mỗi bài 8 đến 15 lần, 2 đến 3 lượt.
- Phiên bản nhỏ nhất (đề xuất): đi bộ nhanh 10 phút.
- Niềm vui ngay lúc làm (đề xuất): chỉ nghe sách nói hoặc nhạc yêu thích khi tập.
- Tín hiệu và giờ tập: anh tự đặt trong ứng dụng.

**Khe 3. Bỏ điện thoại khỏi phòng ngủ (kiểu bỏ, 7 ngày).**
- Cách làm: điện thoại sạc ngoài phòng ngủ, đèn vàng dịu trong phòng, giường chỉ để ngủ. Thay thế tại chỗ: một cuốn sách giấy cạnh giường. Dùng đồng hồ báo thức riêng cho 5:30.
- Mốc giờ: anh tự đặt trong ứng dụng; ứng dụng gợi ý 21:00, tức khoảng 45 phút trước giờ lên giường.
- Đạt khi: điện thoại nằm ngoài phòng ngủ cả đêm.

**Nghi thức tuần, tối Chủ nhật:** thiền tầm nhìn đầy đủ khoảng 28 phút (tích) và rà soát tuần khoảng 5 phút. Giờ bắt đầu: anh tự đặt; ứng dụng gợi ý 20:00 để xong trước mốc điện thoại ra khỏi phòng.

**Chuỗi nhắc nhở (theo giờ dậy 5:30):**
1. 5:30, chuỗi buổi sáng như khe 1.
2. 12:30, chuỗi giữa ngày: ly caffeine cuối trước 13:00, uống đủ nước, ngủ trưa 20 phút trước 15:00.
3. Giờ tập, thứ 2 đến thứ 6: hôm nay là buổi gì, vùng nhịp tim.
4. Mốc giờ khe 3: đèn dịu, điện thoại ra ngoài phòng, không rượu bia.
5. 15 phút trước giờ lên giường.
6. Tối Chủ nhật: mở nghi thức tuần.

**Nền đã có:** cốc nước ấm buổi sáng (anh đã làm hơn nửa năm), ngủ trưa 20 phút.

**Hàng chờ, theo thứ tự:**
1. Học tiếng Anh (tối kể tiếng Việt cho Claude, sáng nói lại tiếng Anh).
2. Thiền tử tế mạnh mẽ với chính mình, tối thứ 3 và thứ 6, khoảng 10 phút.
3. Viết việc số 1 cho ngày mai lúc tối.
4. Tắm nước ấm khoảng 90 phút trước giờ ngủ.
5. Ăn uống (chờ nghiên cứu riêng).

### Văn bản trong ứng dụng
Toàn bộ tiếng Việt. Câu hướng dẫn ngắn về mô hình ba khe và ý nghĩa của 66 ngày ("66 ngày là mốc kiểm tra, có người xong sớm, có người cần đến 5 tháng") lấy từ tệp 05.

## Ngoài phạm vi bản này

- Ứng dụng iOS trên App Store và ứng dụng Windows đóng gói riêng.
- Tài khoản cho hội viên, nhóm nhỏ, cộng đồng.
- Đồng bộ với Strava, Garmin, Apple Health.
- AI tự ghi hay tự đổi dữ liệu trong tài khoản (Trợ lý chỉ đề xuất, anh bấm Áp dụng; đổi từ "AI tự nhận xét" ngày 23/12/2026).

## Kế hoạch và Ghi chú (anh giao tự quyết và đăng luôn, 26/12/2026 22:37)

Thay "Giai đoạn, Ý tưởng" trên thanh điều hướng ở P1.10. Bốn mục là Hôm nay, Hành trình, **Kế hoạch**, **Ghi chú**. Hôm nay và Hành trình giữ nguyên. Thống nhất với ChatGPT qua ba vòng và một lượt rà bản đã xây.

- **Kế hoạch** có ba ngăn Đang làm, Ý tưởng, Xong; Đã xóa nằm cuối ngăn Xong; tìm kiếm không phân biệt dấu, xuyên cả ba ngăn. Ba việc đầu là Ưu tiên (chữ lớn), bên dưới là Còn lại; hai nhãn chỉ hiện khi có từ bốn việc.
- **Giao diện Kế hoạch** (28/12/2026, Claude và ChatGPT thống nhất qua hai vòng): Ưu tiên là một khối xanh nhạt, Còn lại, Ý tưởng, Xong là khối trắng có vạch mảnh, không còn từng thẻ rời, số tròn hay đường nối dọc. Tên việc dùng Be Vietnam Pro cỡ 17 (ưu tiên nét 600, còn lại nét 500); phông có chân chỉ ở tiêu đề trang và số thứ tự ưu tiên. Ngăn đang chọn nền trắng. Mô tả ý tưởng tối đa hai dòng. Mọi thao tác giữ nguyên.
- **Bắt đầu** đưa ý tưởng sang Đang làm, **Để sau** đưa việc về Ý tưởng, đều có Hoàn tác. Một việc không bao giờ hiện hai chỗ. **Đưa lên đầu** có trong hộp chi tiết, kéo sắp xếp như cũ. Ý tưởng chỉ bắt buộc tiêu đề.
- **Rà lại**: từ tám việc đang làm trở lên thì mời một lần, đi từng việc Giữ, Để sau, Xong; dừng và làm tiếp được; đóng là không mời lại.
- **Nút thu âm một chỗ** (anh yêu cầu 27/12/2026): ở Ghi chú, Ý tưởng và Đang làm, nút luôn nằm cố định góc phải dưới, ngay trên thanh điều hướng, vừa tầm ngón cái; thẻ báo hiện phía trên nút, không che nút.
- **Ghi chú**: ô ghi ngay đầu màn, không bắt tiêu đề hay phân loại; nhãn Câu nói, Bài học và sao gắn sau; xóa có Hoàn tác.
- **Dấu cộng và sao chép** (anh yêu cầu 28/12/2026): dấu cộng đứng cạnh kính lúp, cùng chỗ và cùng kiểu với Ý tưởng, Đang làm; chạm là con trỏ vào ô ghi đầu màn để gõ, đang có chữ dở thì viết tiếp. Góc mỗi ghi chú, thẻ Gặp lại và hộp sửa có biểu tượng sao chép: một chạm chép trọn ghi chú, kể cả phần danh sách đang cắt ngắn và chữ vừa sửa chưa lưu.
- **Tự lưu khi đang gõ** (anh yêu cầu 27/12/2026): mỗi phím được giữ ngay trên máy; ngừng gõ ba giây, rời ứng dụng hay mở lại thì chữ lên tài khoản như một ghi chú thật, dù chưa bấm Lưu. Nút Lưu chỉ khép ô lại để viết câu mới. Sửa ghi chú cũ cũng tự lưu. Hai máy cùng sửa thì giữ cả hai bản. Các hộp nhập khác (ý tưởng, việc, lịch trình, thói quen, ghi chú điểm, tạo việc) giữ chữ dở trên máy và hiện lại khi mở đúng hộp đó.
- **Giọng nói**: chạm micro là ghi, chạm ✓ là xong, chép chữ rồi tự lưu; đang gõ dở thì nối vào nháp; chép lỗi thì giữ bản ghi và cho thử lại.
- **Phát lại nhạc**: nút nốt nhạc trong hộp ghi âm (chỉ trên iPhone, mặc định tắt); bật thì ghi xong Super Day gọi Bark (ứng dụng nhận thông báo, miễn phí), và Phím tắt thấy thông báo của Bark thì bấm Phát. Nối Bark một lần trong Cài đặt; mã Bark chỉ giữ trên máy. Ứng dụng khác chiếm micro giữa chừng thì bản ghi tạm dừng và giữ phần đã nói.
- **Gặp lại**: mỗi ngày một ghi chú từ bảy ngày tuổi, ưu tiên sao và ghi chú lâu chưa đọc; Đã đọc thì nghỉ đến mai; Tạo việc đưa vào Kế hoạch và giữ liên kết hai chiều.
- **Dòng cuối ngày** ở Hôm nay tìm được trong Ghi chú, chỉ để xem và mở ngày gốc, không sao chép.
- Đã loại: năm mục điều hướng (chật ở 320); một kho chung gắn thẻ; nhập hai danh sách cũ thành một trong cơ sở dữ liệu (bản ứng dụng cũ còn trong bộ nhớ đệm có thể ghi sai chỗ); bắt chọn thẻ khi ghi; AI tự chuyển ý tưởng cũ thành ghi chú.

## Cần anh chốt

- Giờ tập vận động, mốc điện thoại ra khỏi phòng (em đề xuất 21:00) và giờ nghi thức tối Chủ nhật (em đề xuất 20:00) nay là cài đặt anh tự chọn trong ứng dụng, không cần chốt trong SPEC.
- Đã chốt 12/12/2026 7:48: trên Windows, cài web app hiện có qua trình duyệt Microsoft Edge (một mã nguồn cho cả hai máy, Edge nhận thông báo khi đã đóng cửa sổ), không làm ứng dụng đóng gói riêng.

## Lịch sử thay đổi

- 28/12/2026 6:05: anh thấy phông chữ và giao diện Kế hoạch còn xấu, bảo chụp ảnh thảo luận với ChatGPT rồi làm từ đầu đến cuối, xong mới báo. Đã làm, xem "Giao diện Kế hoạch".
- 28/12/2026 5:56: anh thấy Ghi chú không có dấu cộng để gõ tay như Ý tưởng, Kế hoạch, và muốn một biểu tượng ở góc để sao chép trọn ghi chú sang nơi khác. Đã làm, xem "Dấu cộng và sao chép".
- 27/12/2026 22:09: anh xác nhận trên iPhone thật: ghi âm xong thì nhạc tự phát lại qua Bark. Cùng lúc anh thấy nút thu âm ở Ghi chú nằm lệch phía trên và muốn nó ở đúng chỗ như Ý tưởng, Giai đoạn. Đã làm, xem "Nút thu âm một chỗ".
- 27/12/2026 13:13: anh báo ghi chú chưa kịp bấm Lưu mà thoát hoặc vuốt sang app khác thì mất chữ; yêu cầu mọi chữ đang viết phải được lưu sẵn, bấm Lưu hay chưa cũng vậy. Đã xây, xem "Tự lưu khi đang gõ".
- 27/12/2026 21:44: Phím tắt không cho chọn Super Day (ứng dụng web) làm nguồn thông báo, nên anh chọn đi qua Bark. Phương án để dành: ứng dụng iPhone riêng (99 USD mỗi năm), nhạc chỉ nhỏ đi chứ không dừng.
- 27/12/2026 18:02: anh muốn giữ nút thu cũ mà không phải mở lại nhạc bằng tay. Safari buộc ngắt nhạc khi mở micro, nên làm mức hai: nhạc dừng lúc ghi rồi tự phát lại nhờ lệnh Phím tắt (iOS 27). Chưa kiểm trên iPhone thật.
- 26/12/2026 22:37: anh bảo phối hợp với ChatGPT, thêm giọng nói vào Ghi chú, hai bên tự đề xuất, làm và đăng luôn. Đã xây theo mục "Kế hoạch và Ghi chú".
- 26/12/2026 21:32: anh muốn gộp mục Kế hoạch (trên ứng dụng đang tên Giai đoạn) với mục Ý tưởng, và thêm mục Ghi chú để ghi câu nói, bài học mỗi ngày; Hôm nay và Hành trình không bàn. Anh dặn làm tốt hơn ý anh, trao đổi với ChatGPT, anh duyệt rồi mới xây. 
- 23/12/2026 12:45: anh chọn trên thẻ trong luồng: (1) tín hiệu quá tải chỉ hiện trong Trợ lý, không nhắc ở Hôm nay; (2) Trợ lý chỉ chạy khi anh bấm; (3) làm "báo cáo tuần tối Chủ nhật" theo cách **nhắc 20:00 Chủ nhật, anh chạm thì mới phân tích** (không máy chủ nào tự gọi AI, không thêm khóa). Nhắc mặc định tắt, bật ở công tắc trong màn Trợ lý; thêm loại nhắc `coach_week` vào bảng cài đặt nhắc, đường dẫn `?view=coach&auto=week`. Cũng 12:46 anh cho quyền chủ động: gợi ý nâng cấp nào qua kiểm 2 đến 3 vòng, thấy cần thiết và hiệu quả thì em làm luôn, không cần duyệt (vẫn dưới ba ranh giới của luật lõi).
- 23/12/2026 12:00: anh nhờ (1) bỏ giới hạn 3 thói quen rèn luyện vì làm song song được, (2) mỗi thói quen có chỗ xem tiến trình, (3) AI can thiệp sâu hơn để nhận ra vấn đề và đề xuất, tự duyệt và triển khai luôn, đã kiểm ba vòng. Vênh SPEC hai chỗ, xử lý theo hướng anh chốt: dòng 13/12 "tối đa 2 khó, 3 khó cộng vừa" thành không giới hạn (cột max_slots, max_hard giữ trong cơ sở dữ liệu để không mất dữ liệu nhưng không còn chặn; mục Thói quen ở Cài đặt bỏ), và "AI tự nhận xét" khỏi mục Ngoài phạm vi thành Trợ lý chỉ đề xuất. Cách làm: bảng coach_reports, hàm save_coach_report và mark_coach_applied, đường /api/coach trên máy chủ super-day-voice (khóa OpenAI nằm ở secret của máy chủ), bốn đề xuất kiểm lại trên máy trước khi cho Áp dụng. Vòng 1 khoa học, vòng 2 so phương án (loại: AI tự áp, AI tự tính số, chat tự do, tự gọi mỗi lần mở app, báo cáo cron tự động để dành), vòng 3 chạy trên dữ liệu thật. Chưa kiểm với OpenAI thật và iPhone thật.
- 17/12/2026 11:03: anh muốn thêm âm thanh và rung khi thao tác, không phải âm nền. Đây là điều SPEC đã loại ngày 14/12; anh nêu lại rõ nên em làm theo lời anh (dòng "Âm thanh khi thao tác"). Rung trên iPhone vẫn không làm được vì Safari không có lệnh rung và mẹo công tắc ẩn đã bị chặn từ iOS 26.5.
- 17/12/2026 13:00: trên iPhone, màn Ý tưởng hiện hộp thoại "AudioSession category is not compatible with audio capture" khi bấm micro. Gốc rễ: bộ âm thanh đặt phiên âm thanh kiểu "ambient" cho cả trang, kiểu này không cho thu âm nên Safari từ chối mở micro. Sửa: mọi chỗ đổi phiên đi qua src/lib/audio-session.js; khi ghi âm thì micro giữ phiên (kiểu "auto"), tiếng thao tác im và không đổi phiên cho tới khi tắt micro. Mọi lỗi âm thanh đều im lặng.

- 17/12/2026 10:46: anh giao nâng hiệu ứng và độ mượt cho toàn bộ Super Day, giữ nguyên chức năng và giao diện. Đã làm bộ hiệu ứng ở dòng "Nâng hiệu ứng và độ mượt" trong bảng quyết định, dùng chuyển động sẵn có của trình duyệt, không thêm thư viện (khoảng 5 KB nén). Loại: thư viện chuyển động, hiệu ứng mốc chuỗi ngày (vênh SPEC). Thời tiết và chế độ tối buổi đêm vẫn chờ anh tự nêu.

- 17/12/2026 8:13: ảnh anh gửi cho thấy bản PR 42 đã lên đúng nhưng đường cong dồn ở mép phải vì anh mới chấm từ 14/12; anh chọn "giãn từ ngày chấm đầu tiên". Cùng lúc sửa chữ tiêu đề bị tách dấu trên Windows bằng phông Gelasio (hai dòng mới trong bảng quyết định).
- 17/12/2026 7:52: sau khi gộp PR 41, anh thấy đường cong 7 ngày và 4 đến 6 tuần ngắn quá. Anh chốt: mục Tuần vẽ 30 ngày gần nhất theo ngày, mục Tháng vẽ 52 tuần gần nhất theo tuần (dòng "Đường cong Lối sống nhìn dài hạn" trong bảng quyết định, thay dòng 6:09). Điểm số, so với khoảng trước, từng thói quen và gợi ý vẫn tính trên đúng tuần hay tháng đang xem.
- 17/12/2026 6:09: anh thấy đường cong Lối sống ở Hành trình đang đo theo tuần cả khi xem một tuần. Gốc rễ: đường cong lấy đúng đơn vị của mục đang xem làm đơn vị mỗi điểm (xem tuần thì mỗi điểm một tuần, 12 tuần lùi từ hôm nay; xem tháng thì 12 tháng), theo dòng chốt 14/12 6:43. Anh chốt: mục Tuần thì mỗi điểm một ngày, mục Tháng thì mỗi điểm một tuần (dòng mới trong bảng quyết định). Điểm số, so với khoảng trước, từng thói quen và gợi ý không đổi cách tính.
- 14/12/2026 7:27: anh giao nâng cấp trải nghiệm toàn bộ Super Day, không đổi chức năng. Đã nghiên cứu (Apple Human Interface Guidelines phần rung và chuyển động, chuẩn chuyển động của Emil Kowalski, hỗ trợ View Transitions trên Safari 18 trở lên), dùng thử ở 390 và 1440 điểm ảnh, tự phản biện ba vòng, rồi xây (dòng "Trải nghiệm chạm và chuyển động" trong bảng quyết định). Loại: rung trên iPhone, vuốt đổi thẻ hoặc đổi ngày, âm thanh. Thời tiết và chế độ tối buổi đêm chờ anh chọn vì cần quyền vị trí, dịch vụ ngoài hoặc đổi màu toàn bộ.

- 14/12/2026 5:51: anh duyệt cả năm đề xuất ở trang https://claude.ai/artifact/JcDJD3oC2FB8tY7gw5Yq2g và lát A được xây: chấm điểm 1 đến 10, dưới 5 bắt buộc lý do, trang Danh sách thói quen có thanh hành động, đến mốc hỏi một câu, tổng kết tuần theo điểm và lý do (đoạn "Lát A" trước P1.1, bốn dòng trong bảng quyết định). Thêm cột habit_logs.score, reason_tags, note và habits.graduated_on. Lát B (biểu đồ Lối sống trong Hành trình) chờ làm tiếp.
- 14/12/2026 6:43: anh bảo làm luôn sáu ý: tinh giản chữ và dùng biểu tượng, Nhịp sống chỉ xem có vuốt Rèn lại/Xóa, tổng kết và đường cong lối sống chuyển sang Hành trình theo tuần và tháng, Còn dang dở chỉ còn việc ghi lại nhiều lần, màn mở đầu hiện câu chuyện ngay với một nút Đọc tiếp (năm dòng trong bảng quyết định).
- 13/12/2026 14:37: anh bảo làm lát 2. Đã xây ba mức có điểm, tích bù hôm qua, màn đến mốc với bốn câu mức tự động, rà soát tối Chủ nhật (đoạn "Lát 2" trước P1.1). Thêm cột habits.level_2, habit_logs.level, bảng habit_reviews.
- 13/12/2026 14:00: anh trả lời bảy câu ở trang phác thảo Hôm nay mới (https://claude.ai/artifact/5DidXdNwY2D87k5EgqALnG) và bảo triển khai: (1) ba việc ngang nhau như ngày xưa, thay "1 + 2" ở P1.10 và quyết định bỏ Việc nhỏ lúc 19:56 ngày 12/12; (2) hướng A hai ô Thói quen rèn luyện và Nhịp sống, trang Danh sách thói quen có ô tích và mục Chờ (sửa P1.1); (3) ba mức có điểm (sửa P1.3, xây ở lát 2); (4) tối đa 2 khó, 3 khó cộng vừa; (5) mốc Dễ 30, Vừa 66, Khó 100 ngày (sửa P1.9 mục 5, mốc là điểm xem xét); (6) gán độ khó cho thói quen đang có: Nhịp ngủ và dậy Khó, Vận động Khó, Điện thoại Vừa, Ra ánh sáng Dễ; (7) gộp tích bù hôm qua và rà soát tối Chủ nhật vào lát 2. Đến mốc thì hỏi bốn câu mức tự động rồi gợi ý chuyển sang Nhịp sống (sửa P1.7, lát 2). Lát 1 xây ngay.
- 12/12/2026: bản nháp 1, viết từ tệp 01 và tệp 05 của dự án Business.
- 12/12/2026 7:21: anh chọn kiểu A và duyệt SPEC, phiên bản 3.
- 12/12/2026 7:48: anh duyệt kế hoạch triển khai P1 tám đợt và chốt bốn điểm vênh: (1) ba lời nhắc cũ sáng, trưa, tối chuyển thành ba chuỗi nhắc sửa được, lời đổi sang "Việc số 1"; (2) P1.10 "1 + 2" thay câu "Màn Hôm nay và ba việc quan trọng giữ nguyên" ở P1.1; (3) Windows dùng Super Day bằng cách cài web app qua Microsoft Edge, đóng mục Cần anh chốt; (4) chuỗi nhắc hẹn giờ trước với OneSignal để đến đúng phút. Lỗi B0 tạm gác, anh tự theo dõi trên máy thật; chưa ghi là đã sửa. Triển khai bắt đầu từ đợt 2.
- 13/12/2026 10:09: sau nghiên cứu kiểm chứng hai vòng về Nhịp sống (báo cáo https://claude.ai/artifact/Y9bGvfUAyGd9kEdEMiWZyy), anh chọn hướng A1 "chia theo buổi, hai tầng sức" và chốt ba điểm vênh: (1) P1.1 ba vùng thành bốn vùng, thêm Việc nhẹ trong nhịp; (2) P1.10 khối Nhịp sống hôm nay hiện cả việc nhẹ, nền mờ và dòng nghỉ, chia theo buổi; (3) chuỗi buổi sáng tích một chạm thay cho "nhắc, không tích riêng". Lát 1 xây ngay; lát 2 và lát 3 chờ anh duyệt.
- 12/12/2026 19:56: anh chốt bỏ phần Việc nhỏ hoặc lời nhắc khỏi màn Hôm nay (sửa P1.10); thanh điều hướng bốn mục chia đều chiều ngang iPhone.
- 12/12/2026 18:14: anh thấy bản nâng cấp chưa ổn vì Nếp sống tách thành mục riêng và chưa thêm được thói quen. Anh duyệt: (1) Nhịp sống gắn vào màn Hôm nay, thanh điều hướng còn bốn mục, ba vùng chuyển sang trang Quản lý nhịp sống (sửa P1.1, P1.10); (2) thêm thói quen bằng bộ mẫu hoặc tự tạo ba bước; (3) tích một chạm và tỉ lệ tuần ngay trong Hôm nay; (4) hai điểm riêng là điểm làm và điểm tự động; (5) xây theo lát dùng được: đợt A gồm khối Nhịp sống, bộ mẫu, tích mỗi ngày, tỉ lệ tuần; đợt B gồm màn chi tiết, nghi thức Chủ nhật, tốt nghiệp; đợt C gồm chuỗi nhắc đúng giờ. Chưa chốt: hít đất 150 cái, gập bụng, gọi điện về nhà và đọc sách (thấy trong việc cũ) có đưa vào danh sách không.
- 12/12/2026 7:15: bản nháp 2 theo ý anh. Thêm P1.8 mốc giờ do người dùng chọn (thay cho các giờ cố định ở mục Cần anh chốt), P1.9 màn chi tiết thói quen có chấm điểm, P1.10 sắp xếp lại màn Hôm nay hai kiểu A và B.
