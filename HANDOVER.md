# Bàn giao Super Day

Cập nhật lần cuối: 28/12/2026.

## 28/12/2026: Giao diện Kế hoạch

- Gốc rễ của cảm giác thô: tên việc ưu tiên dùng phông có chân cỡ 24, phần còn lại phông khác nên một danh sách có hai giọng; cột số tròn ăn 48 điểm ngang; `h2 { text-wrap: balance }` ép tên việc xuống dòng sớm; mỗi việc một thẻ có viền; tiêu đề trang khít chữ tới mức "Kế hoạch" dính nhau.
- Thêm Be Vietnam Pro nét 500 và 600 (`public/fonts`, từ @fontsource/be-vietnam-pro 4.5.8, giấy phép OFL), đã vào danh sách lưu sẵn của `sw.js`. Màn khác dùng được luôn.
- Khối liền dựng bằng CSS ở cuối `styles.css`; dòng đầu, cuối khối mang `data-block-start`, `data-block-end` do `blockEdges()` trong `roadmap-drag.js` tính, dùng chung cho lúc vẽ và lúc đang kéo.
- Ý kiến ChatGPT không theo: chữ 12 đến 16 (nhỏ khi đọc trên điện thoại), vạch vàng cạnh trái, ngăn chọn xanh đậm, chữ mô tả #667060 (nhạt hơn màu đang dùng).
- Kiểm: `tests/ui/ke-hoach-dep-hon.spec.mjs` cùng các bài kéo thả, vuốt có sẵn. Ảnh trước và sau: `super-day/ke-hoach-dep-hon/`. Chưa kiểm trên iPhone thật.

## 28/12/2026: Dấu cộng và sao chép ở Ghi chú

- Gốc rễ: ô "Câu nói, bài học…" vốn gõ tay được, nhưng trông không giống lối vào, còn mọi màn khác đều có dấu cộng. Nay dấu cộng (`data-note-action="new"`) đưa con trỏ vào chính ô đó, không mở hộp riêng, nên chỉ có một nháp và một đường tự lưu.
- `src/lib/copy-text.js`: gọi Clipboard API ngay trong lần chạm (iPhone đòi vậy), bị từ chối hay không có thì chọn chữ trong ô tạm rồi `execCommand('copy')`; ô tạm nằm trong hộp đang mở nếu có. Không chép được thì báo rõ.
- Chữ được chép là chữ đang thấy: `wordsOf()` ưu tiên hộp sửa đang mở, rồi nháp, rồi ghi chú đã lưu.
- Máy tính: nút Tạo việc, Xóa hiện khi rê chuột trước đây đè lên ngôi sao; nay đứng cạnh sao và sao chép.
- Kiểm: `tests/ui/them-va-chep-ghi-chu.spec.mjs` (390, 320, 1440). Ảnh: `super-day/them-va-chep-ghi-chu/`. Chưa kiểm trên iPhone thật.

## 27/12/2026: Nút thu âm một chỗ

- Gốc rễ: Ghi chú vẽ nút riêng trong ô ghi (`.note-mic`), còn Ý tưởng và Đang làm dùng nút chung `.voice-launch` trong `shell()`. Nay cả ba màn dùng một nút trong `shell()`, chỉ khác lệnh, nên vị trí không thể lệch nhau nữa. Màn mới cần ghi âm thì thêm vào biến `voice` ở đó, không vẽ nút riêng.
- Màn dưới 1024 điểm ảnh: `#toast` nằm trên nút (thẻ "Đã lưu" từng che một phần nút ở cỡ 320, vướng khi ghi liên tiếp).
- Đang tìm kiếm mà chạm nút thu thì ô tìm đóng lại, để thấy ghi chú mới. Khi bàn phím mở, nút ẩn cùng thanh điều hướng, như ở Ý tưởng.
- Kiểm: `tests/ui/nut-thu-am.spec.mjs` (390, 320, 1440). Ảnh: `super-day/nut-thu-am/`.

## 27/12/2026: Phát lại nhạc sau khi ghi âm

- Gốc rễ nằm trong WebKit, mã web không sửa được: `AudioSessionIOS.mm` đặt PlayAndRecord không kèm mixWithOthers hay duckOthers nên iPhone ngắt nhạc; `AudioSessionCocoa.mm` tắt phiên bằng `setActive:NO withOptions:0`, thiếu notifyOthersOnDeactivation nên ứng dụng nhạc không được báo phát tiếp. Các kiểu `navigator.audioSession.type` không bù được: khác PlayAndRecord thì micro không mở.
- Cách vòng: 0,5 giây sau khi micro tắt, `src/lib/music-resume.js` gọi `https://api.day.app/<mã>/Ghi xong/...` của Bark (App Store id1403753865, miễn phí). Bark hiện thông báo không tiếng, lệnh tự động "Khi nhận thông báo từ Bark" của Phím tắt (iOS 27) bấm Phát. Nút nốt nhạc ở hộp ghi âm mặc định tắt, dán đường dẫn Bark trong Cài đặt thì bật; cả hai chỉ hiện trong ứng dụng đã cài trên iPhone.
- Mã Bark nằm ở `super-day:bark:v1` trên máy, không lên tài khoản, không vào bản xuất dữ liệu, không vào kho mã. Ai có mã này cũng gửi được thông báo tới máy của anh.
- Bản đầu (PR 52) gửi thông báo tại máy của chính Super Day. Bản đó không chạy được: 27/12 21:37 anh kiểm trên iPhone, danh sách ứng dụng của lệnh Thông báo không có Super Day. Bark thì có (21:45).
- Ghi liên tiếp: vừa gọi Bark thì lần mở micro kế tiếp chờ đủ 2,5 giây (`musicSettled`) để nhạc không cướp micro. Đang ghi tiếp thì không gọi. Ứng dụng khác vẫn chiếm được micro (sự kiện `mute`) thì bản ghi tự tạm dừng, báo rõ, có micro lại thì tự ghi tiếp.
- Ô dán Bark: chữ dán vào thì nối ngay, gõ tay từng chữ thì chờ gõ xong. Mã bị Bark từ chối thì giữ mã cũ.
- Đã loại: Web Speech API; phát tiếng nền trước khi mở micro; mở Phím tắt bằng đường dẫn (nhảy khỏi ứng dụng); ntfy (10 tin mỗi giờ tới iPhone); Pushcut (cần tài khoản). Giọng đọc speechSynthesis cũng loại: iOS chỉ cho nhạc phát tiếp khi chính phiên đã ngắt nhạc báo kết thúc (OpenWhispr PR 3589, thử trên iPhone 16 Pro, iOS 27.2), và WebKit đang tách giọng đọc sang phiên riêng (WebKit bug 218815).
- Nhạc chỉ nhỏ đi thì cần ứng dụng iPhone riêng thu âm bằng mã gốc, tài khoản Apple 99 USD mỗi năm. Anh chưa chọn.
- Kiểm: `tests/ui/phat-lai-nhac.spec.mjs`. Ảnh: `super-day/phat-lai-nhac/`. Anh đã thử trên iPhone thật (iOS 27, YouTube trong cửa sổ nhỏ) ngày 27/12 22:09: chạy đúng.

## 27/12/2026: Tự lưu khi đang gõ

- Gốc rễ (đều tái hiện được trên bản cũ): (1) hộp sửa ghi chú chỉ lưu ở sự kiện `close`, iPhone đóng hẳn ứng dụng thì không có sự kiện đó; (2) lúc mở ứng dụng, trong khi kiểm phiên đăng nhập, màn hình là bản trải nghiệm nên chữ gõ vội vào khóa nháp `demo`, vào tài khoản xong thì không còn thấy; (3) nháp ô ghi chỉ nằm trong ô đó trên một máy, không vào danh sách và không lên tài khoản; (4) các hộp nhập khác không giữ gì, riêng ý tưởng chỉ giữ trong bộ nhớ tạm. Chưa biết chắc lần mất chữ của anh rơi vào trường hợp nào.
- `src/lib/notes.js`: nháp `{ text, voice, id, sent }`; `keepDraft` tạo hoặc sửa ghi chú thật qua `save_note` sau `PAUSE` 3 giây và khi `visibilitychange`, `pagehide`; mỗi ghi chú chỉ có một lần gửi đang chờ. Khóa `super-day:note-edit:v1:<chủ>` giữ bản sửa dở, `resume()` lưu nốt khi mở lại. `adopt()` đưa nháp `demo` chưa lưu vào tài khoản. Tự lưu chờ `fresh()` (đã tải xong dữ liệu mới) để thấy bản sửa từ máy khác.
- `src/lib/form-drafts.js`: form nào mang `data-draft` thì giữ chữ theo từng phím ở `super-day:form-draft:v1:<chủ>`, xóa khi lưu xong; ✕ hay chạm ra ngoài thì giữ. Thay cho `ideaDrafts`.
- `src/app.js`: còn phiên trên máy thì hiện "Đang mở không gian của bạn…" thay cho bản trải nghiệm; `repaint()` không thay ô ghi khi đang gõ; `splitNote()` giữ cả hai bản khi ghi chú bị CONFLICT.
- Không đổi cơ sở dữ liệu. Giọng nói: bản ghi âm vốn đã giữ từng đoạn trong IndexedDB, không phải sửa.
- Kiểm: `tests/ui/tu-luu-nhap.spec.mjs` (390, 320, 1440, chặn mọi sự kiện tạm biệt rồi đóng trang). Ảnh: `super-day/tu-luu-nhap/`.
- Chưa kiểm trên iPhone thật. Chưa giữ: câu đang hỏi Trợ lý.

## 26/12/2026: Kế hoạch gộp và Ghi chú

- Kế hoạch: `src/lib/workspace.js` (`planEntries`, `renderPlan`), mã màn bên trong vẫn là `phases`; `?view=ideas` cũ mở ngăn Ý tưởng, ngăn lưu ở `&tab=`. Hai danh sách `phases`, `ideas` trong `workspace_lists` giữ nguyên. Bắt đầu một ý tưởng = thêm một phase CÙNG id (một thao tác, không sửa ý tưởng); Để sau = `status: 'later'` trên chính phase đó. Ý tưởng có phase cùng id hoặc `phaseId` còn tồn tại thì không hiện, nên không mất và không trùng.
- Ghi chú: `src/lib/notes.js`, bảng `super_day.notes`, hàm `save_note` (migration `20261226154327_notes`, đã chạy thật 26/12; sao lưu `sao_luu.workspace_lists_truoc_ghi_chu`). Hàm `mutate` không đổi. Ghi qua hàng đợi với loại `note`. Xóa là xóa mềm.
- Giọng nói dùng `createVoiceRecorder`; tùy chọn mới `finishLabel` đổi máy bay giấy thành ✓.
- Kéo sắp xếp: `roadmap-drag.js` biết vạch "Còn lại" (`data-roadmap-divider`) và ba việc đầu (`data-priority`).
- Kiểm: `tests/notes.test.mjs`, `tests/ui/ke-hoach-ghi-chu.spec.mjs` (tám ca), khối Ghi chú trong `tests/database.sql`. Ảnh: `super-day/ghi-chu-va-ke-hoach/that/`.
- Chưa kiểm: micro và bàn phím trên iPhone thật, máy chủ chép giọng nói thật.

## 23/12/2026: Bỏ giới hạn thói quen, màn tiến trình, Trợ lý AI

- Bỏ chặn khe/khó ở `apply_lifestyle_mutation` (migration `20261223050000_unlimited_habits_coach`, sao lưu `sao_luu.lifestyle_settings_truoc_khong_gioi_han`, `sao_luu.ham_truoc_khong_gioi_han`) và ở giao diện (`habits-view.js` bỏ `blocked`, hộp "Đã đủ việc khó", mục Thói quen ở Cài đặt). Cột `max_slots`, `max_hard` giữ nguyên.
- Màn tiến trình: `src/lib/habit-detail.js` vẽ số liệu của `src/lib/coach.js` (`habitProgress`, `localSignals`). URL `?view=habit&id=`. Chạm tên thói quen đang rèn hoặc đã thành nếp mở nó; việc ở Chờ vẫn mở thẻ.
- Trợ lý: `src/lib/coach-view.js`, `worker/src/coach.js`, bảng `super_day.coach_reports`. Đề xuất đi qua `actionToChange` rồi `queue('habit')`.
- Chưa kiểm: gọi OpenAI thật (container không có khóa), iPhone thật. Việc còn lại gợi ý: báo cáo tự động Chủ nhật bằng cron, nhắc đúng lúc theo mẫu.
- Test: `tests/coach.test.mjs`, `tests/ui/khong-gioi-han-tro-ly.spec.mjs`, khối Trợ lý trong `tests/database.sql`. Ảnh: `super-day/khong-gioi-han-tro-ly/`.

### Nhắc báo cáo tuần của Trợ lý (23/12/2026, buổi chiều)
- Migration `20261223080000_coach_week_reminder.sql`: loại nhắc `coach_week` (20:00, mặc định TẮT, có sẵn cho tài khoản cũ và mới), `claim_due_reminders` chỉ tạo việc vào Chủ nhật giờ địa phương. Sao lưu `sao_luu.reminder_settings_truoc_coach_week`, `sao_luu.ham_truoc_coach_week`.
- Edge Function `reminders` đọc nội dung và đường dẫn từ `_shared/notifications.js` (`?view=coach&auto=week`); cần đăng lại Edge Function sau khi gộp (workflow tự đăng).
- Ứng dụng: công tắc ở màn Trợ lý; `coach.autoRun()` chạy một lần khi mở từ nhắc, bỏ qua nếu hôm nay đã có báo cáo tổng quan, hỏi đồng ý dữ liệu nếu chưa đồng ý.
- Chưa kiểm: nhắc đến máy iPhone thật; OneSignal chỉ báo "sent".

## 17/12/2026 18:21: Kéo sắp xếp Giai đoạn với tên dài

Anh báo năm dòng cuối màn Giai đoạn không kéo được, giữ vào thì iPhone hiện "Sao chép". Gốc rễ có hai lớp: `roadmap-drag.js` chỉ cho kéo từ khoảng trống của thẻ (`blankCard` loại mọi nút, kể cả nút tên), mà tên dài xuống hai, ba dòng thì nút tên phủ gần hết thẻ; và `.roadmap-card` chỉ có `user-select: none` không tiền tố, Safari trên iPhone bỏ qua nên giữ vào chữ là chọn chữ. Sửa: `grabCard` nhận cả nút tên và vòng số thứ tự; chuột chỉ bắt con trỏ khi đã kéo thật (cú bấm vào tên vẫn mở chi tiết); thả tay sau khi đã nhấc thì `touchend` chặn cú chạm vào tên; `.roadmap-step` có `-webkit-user-select: none` và `-webkit-touch-callout: none`. Kiểm thử: hai bài mới trong `tests/ui/roadmap.spec.mjs` (bản cũ trượt, bản mới đạt). Ảnh: `super-day/keo-giai-doan/`. Chưa kiểm trên iPhone thật. Danh sách kéo thả khác: không có (Ý tưởng, Nhịp sống chỉ vuốt).

## 17/12/2026 13:00: Micro không mở được vì tiếng thao tác

Trên iPhone, sau PR 44, bấm micro ở màn Ý tưởng (và mọi màn ghi âm dùng chung reflection-voice.js) hiện lỗi "AudioSession category is not compatible with audio capture". Gốc rễ: sound.js đặt navigator.audioSession.type = 'ambient' ở lần chạm đầu, kiểu này cấm thu âm. Sửa: src/lib/audio-session.js giữ phiên âm thanh chung; holdCapture() đặt 'auto' trước getUserMedia và chỉ nhả khi tắt micro (stopTracks); trong lúc đó sound.js không phát, không đổi phiên và tạm ngưng AudioContext. Kiểm thử: idea-voice.spec.mjs "UI sounds never block the mic" (giả lập Safari từ chối khi phiên là 'ambient'; bản cũ trượt, bản mới đạt). Chưa kiểm trên iPhone thật.

## 17/12/2026 11:03: Âm thanh khi thao tác

- `src/lib/sound.js`: Web Audio tổng hợp (`pluck` kiểu kalimba, `knock` gõ gỗ), thang ngũ cung, máy nén nhẹ; mở khóa ở lần chạm đầu; `navigator.audioSession.type = 'ambient'` để tôn trọng gạt im lặng; `navigator.vibrate` nếu có. Khóa localStorage `super-day:sound:v1` (`off` là tắt). Nối vào `motion.after` (tích, bỏ tích, xong ba việc, lưu điểm), `navigate`, `openDialog`, khép ngày, bộ nghe click (đổi thẻ, vuốt, Đến mốc) và sự kiện `score-tick` từ `habits-view` `paint`.
- Kiểm: `tests/ui/am-thanh.spec.mjs` đếm nốt phát qua `OscillatorNode.start`. Bản nghe thử các tiếng: `super-day/hieu-ung-nang-cap/am-thanh-mau.mp3` (dựng bằng OfflineAudioContext, `work/render-sound.mjs` không lưu trong kho). Chưa nghe trên iPhone thật.

## 17/12/2026: Nâng hiệu ứng và độ mượt

- `src/lib/motion.js`: thêm lò xo (`linear()`, có dự phòng cubic-bezier), `burst` (tia sáng, lớp `.spark-layer` tự gỡ), `grow` (thanh dài ra bằng scaleX thay cho width), `roll` (con số trồi lên), `countUp`, `enter` (vào màn: hiện theo tầng, vòng tỉ lệ quét, đường cong vẽ khi cuộn tới qua IntersectionObserver), chuyển màn có hướng (`html[data-vt-dir]`). `motion.direction(from, to)` theo thứ tự thanh điều hướng.
- Gốc rễ lỗi cũ đã sửa: `before()` lấy màn từ `state.view` vốn đã đổi sang màn mới trước khi vẽ, nên phép so "đổi màn" trước đây không bao giờ đúng. Nay lấy màn đang hiện từ lớp `.page-<màn>`.
- `habits-view.js` `curve()`: thêm `polygon.curve-area` và `pathLength="1"` cho đường cong. `app.js`: `motionDir` cho hướng của lần vẽ kế tiếp (‹ › ở Hành trình, điều hướng).
- CSS: mục "Nâng hiệu ứng và độ mượt (17/12/2026)" cuối `styles.css`. Vòng tỉ lệ dùng `@property --rate` (vẽ lại một phần tử nhỏ, không tính lại bố cục).
- Kiểm thử: `tests/ui/hieu-ung-nang-cap.spec.mjs`; bài giả `createMotion` trong `tests/auth.test.mjs` thêm `enter`, `direction`. Ảnh và video: `super-day/hieu-ung-nang-cap/`. Muốn quay chuyển màn trong Playwright phải giả `navigator.webdriver = false`; quay video bằng CDP `Page.startScreencast` rồi ffmpeg (Playwright recordVideo cần ffmpeg-1013 không có sẵn). Chưa kiểm trên iPhone thật.

## 17/12/2026 8:13: Đường cong giãn từ ngày chấm đầu tiên, phông tiêu đề Gelasio

- `lifestyleSeries` cắt phần trống trước lần chấm đầu tiên của tài khoản (tối thiểu `CURVE_MIN` 2 điểm); `curve()` ghi nhãn từng điểm khi có từ 8 điểm trở xuống.
- Gốc rễ chữ "Lô´i sô´ng": `--display`, `--serif` và vài chỗ chữ nghiêng dùng Georgia; Georgia trên Windows thiếu chữ tiếng Việt dựng sẵn nên trình duyệt ghép dấu rời. Nay đóng gói Gelasio (OFL, cùng dáng Georgia) ở `public/fonts/Gelasio-*.woff2` (thường và nghiêng, hai phần latin và vietnamese theo unicode-range), thêm vào bộ nhớ đệm `sw.js`. Chưa kiểm trên Windows thật trong container (container không có Georgia); đã kiểm phông nạp được và đủ chữ.

## 17/12/2026 (sau PR 41): Đường cong Lối sống 30 ngày và 52 tuần

- Anh thấy bản PR 41 ngắn quá. `lifestyleSeries(data, end, unit)` nay vẽ `CURVE_POINTS` (tuần 30 ngày, tháng 52 tuần thứ Hai đến Chủ nhật) kết thúc ở `end` (cuối khoảng đang xem hoặc hôm nay). `curve()` trong `habits-view.js`: đường nối qua ngày chưa chấm, chấm nhỏ khi nhiều điểm (lớp `dense`), dải `curve-focus` đánh dấu khoảng đang xem, nhãn trục mỗi 7 ngày (d/m) hoặc đầu mỗi tháng (T1 đến T12).
- Kiểm thử: `tests/ui/bieu-do-ngay-tuan.spec.mjs` với một năm điểm giả lập. Ảnh: `super-day/bieu-do-ngay-tuan/`.

## 17/12/2026: Đường cong Lối sống chạy theo ngày (mục Tuần) và theo tuần (mục Tháng)

- Gốc rễ: `lifestyleSeries(data, end, unit, 12)` dùng chính `unit` của thanh chọn khoảng làm bước của mỗi điểm và lùi 12 bước từ hôm nay, nên mục Tuần vẽ 12 tuần, mục Tháng vẽ 12 tháng, và đường cong không đi theo khoảng đang xem.
- Sửa ở gốc: `lifestyleSeries(data, from, to, unit)` nay nhận đúng khoảng đang xem. `week` cho 7 điểm ngày; `month` cho các tuần thứ Hai đến Chủ nhật cắt theo ranh tháng (4 đến 6 điểm). Nhãn trục: T2 đến CN, hoặc ngày đầu tuần như 7/12. `aria-label` ghi "theo ngày" hoặc "theo tuần".
- Đã rà: Hành trình chỉ có hai khoảng Tuần và Tháng (không có Quý, Năm). Vòng tỉ lệ, lịch Nhịp thực hiện, điểm từng thói quen đều tính trên đúng khoảng đang xem, không có lỗi cùng gốc.
- Không đổi cơ sở dữ liệu. Kiểm thử: `tests/domain.test.mjs`, `tests/ui/bieu-do-ngay-tuan.spec.mjs` (390, 320, 1440). Ảnh: thư mục dự án `super-day/bieu-do-ngay-tuan/`.

## 15/12/2026: Chống chạm nhầm thanh điểm, Câu chuyện hôm nay tràn viền

- Gốc rễ chạm nhầm: `.score-bar` cũ đặt `touch-action: none` trên cả dải cao 44 điểm ảnh rộng hết thẻ, và `pointerDown` chấm ngay khi ngón tay chạm xuống. Vì vậy mọi cú lướt dọc bắt đầu trên thanh vừa không cuộn được trang vừa đổi điểm.
- `habits-view.js`: thanh nay `touch-action: pan-y`; `pointerDown` với cảm ứng chỉ nhận khi chạm trong 24 điểm ảnh quanh tâm núm (`onKnob`), bắt đầu kéo khi đi ngang 8 điểm ảnh và ngang hơn dọc 1,2 lần, hoặc giữ yên 280 ms (`HOLD_MS`); đi dọc trước hoặc trình duyệt gửi `pointercancel` thì bỏ, không lưu. Khi đang kéo thì `touchmove` không thụ động chặn cuộn. Chuột vẫn chấm ở bất kỳ chỗ nào trên thanh. Ô số luôn mở `openScore` có hàng `score-pick` 1 đến 10 (`pickScore`: từ 5 lưu ngay giữ ghi chú đang gõ, dưới 5 vẽ lại tấm với phần lý do).
- `daily-opening.js`: tài khoản thật đi nhánh `showStory` (trang đọc `.daily-story`); bìa địa danh của bản trải nghiệm giữ nguyên hiệu ứng vỡ ảnh. `opening-story.js` có `fillStory` thay `installOpeningStory`; `story-gallery.js` nhận vị trí ảnh bìa và có chấm vị trí.
- Không đổi cơ sở dữ liệu. Kiểm thử: `tests/ui/cham-nham-cau-chuyen.spec.mjs` (cuộn bằng chuỗi chạm thật qua CDP). Trang Hôm nay cuộn trong `main`, không phải `window`. Ảnh: thư mục dự án `super-day/cham-nham-cau-chuyen/`.
- Chưa kiểm trên iPhone thật. Nếu anh còn thấy chạm nhầm: hỏi thao tác cụ thể (lướt nhanh hay chạm dừng cuộn) để chỉnh `DRAG_SLOP` hoặc vùng núm.

## 14/12/2026 7:27: Trải nghiệm chạm và chuyển động (không đổi chức năng)

- `src/lib/motion.js`: `before(app, view)` chụp trạng thái ngay trước khi vẽ lại (ô việc đã xong, thanh tiến độ, thanh điểm theo `data-saved`, các phần tử `data-pop`), `after` so sánh rồi chỉ chạy hiệu ứng ở chỗ vừa đổi (lớp `just-done`, `just-scored`, `just-changed`, `just-invited`; thanh tiến độ và thanh điểm chạy bằng Web Animations từ giá trị cũ). `transition(update)` bọc `navigate()` bằng View Transitions; bỏ qua khi có hộp thoại, Giảm chuyển động, `navigator.webdriver` (kiểm thử tự động) hoặc trình duyệt chưa hỗ trợ. `dayPart(hourIn(zone))` đặt `html[data-daypart]` mỗi lần vẽ.
- `app.js`: `.day-editor.all-done` khi xong mọi việc đã đặt mà chưa khép ngày (nút Khép lại ngày màu chính); `enterPage()` cho khối hiện lần lượt lần đầu mở; `syncScrolled()` đặt `.page.is-scrolled`. Bỏ đoạn tự chạy thanh tiến độ 0 đến 100% cũ (lớp chuyển động thay).
- `habits-view.js`: `data-saved` trên thanh điểm, lớp `moving` khi kéo (bỏ chuyển tiếp để bám tay), ô số nảy mỗi nấc (`tick`), `tab-moved` khi đổi thẻ.
- `swipe-actions.js`: vận tốc vuốt trên 0,11 điểm ảnh mỗi mili giây thì mở hoặc đóng theo hướng vuốt; biến `--reveal` cho hai nút hiện dần.
- CSS: khối "Trải nghiệm chạm và chuyển động" cuối `styles.css`. Mọi chuyển dịch nằm trong `prefers-reduced-motion: no-preference`; rê chuột chỉ sáng khi có chuột thật (iPhone giữ trạng thái rê sau khi chạm).
- Kiểm thử: `npm test` 71/71 (tệp `auth.test.mjs` thêm bản giả `createMotion`), Playwright 92/92, thêm `tests/ui/trai-nghiem.spec.mjs`. Ảnh: thư mục dự án `super-day/trai-nghiem/`.
- Chờ anh chọn: sắc nền theo thời tiết, chế độ tối buổi đêm. Rung trên iPhone không làm được (Apple chặn từ iOS 26.5).

## 14/12/2026 6:43: Tinh giản, Lối sống ở Hành trình, màn mở đầu hiện câu chuyện

- Bỏ chữ hướng dẫn thừa ở Hôm nay, Danh sách thói quen, Hành trình, Cài đặt (bỏ cả mục Sao lưu & đồng bộ vì chỉ có chữ), nút chữ đổi sang biểu tượng có aria-label.
- Nhịp sống ở Hôm nay chỉ xem, vuốt trái có Rèn lại (data-habit-action toggle) và Xóa (delete).
- Hành trình: habits.journeyBlock(from, to, unit) vẽ mục Lối sống; domain.js thêm lifestyleScore, periodSummary, lifestyleSeries, monthStart/monthEnd/shiftMonth, repeatedUndone. Còn giữ của Nhịp sống ghi habit_reviews kind weekly với ngày = min(Chủ nhật, hôm nay); reviewSuggestion gom theo tuần.
- Bỏ weeklyCard, openWeekly, submitWeekly, form habit-weekly-form.
- Màn mở đầu: bỏ nút Vào Hôm nay; thêm đoạn đầu .opening-story-lead; nút Đọc tiếp; bài đọc luôn có ‹ Về Hôm nay.
- Không đổi cơ sở dữ liệu. Ảnh: thư mục dự án super-day/tinh-gian/.

## 14/12/2026: Hôm nay mới, lát A (điểm 1 đến 10, lý do, Danh sách thói quen, tổng kết tuần)

- Anh báo em hiểu sai (5:36), em làm trang đề xuất https://claude.ai/artifact/JcDJD3oC2FB8tY7gw5Yq2g, anh duyệt cả năm câu (5:51).
- Đã xây: thanh điểm 1 đến 10 (`scoreBar`, `pointerDown`, `keyDown` trong `habits-view.js`), tấm lý do `#habit-score-form` (dưới 5 bắt buộc lý do), trang Danh sách thói quen chọn nhiều rồi Chuyển sang rèn luyện hoặc Xóa, Đã thành nếp ghi `graduated_on`, đến mốc hỏi một câu, Tổng kết tuần (`weekSummary` trong `domain.js`).
- Migration `20261213231156_habit_scores` (đổi tên theo version thật khi chạy): thêm `habit_logs.score`, `reason_tags`, `note`, `habits.graduated_on`; quy đổi lần tích cũ; hàm `apply_lifestyle_mutation` nhận `score`.
- Lỗi đã gặp: cú click sau khi thả tay trên thanh rơi vào nền hộp thoại và đóng tấm lý do, nên `pointerDown` nuốt cú click đó và lưu điểm ở lượt sau. Kiểm thử chạm thanh phải cuộn thanh vào màn hình trước.
- Còn lại: lát B biểu đồ Lối sống trong Hành trình (đường điểm trung bình 7 ngày, bảng màu theo ngày, xếp hạng 4 tuần, giai đoạn đặc biệt); lát 3 chuỗi nhắc đúng giờ.

## 13/12/2026 14:37: Hôm nay mới, lát 2 (ba mức có điểm, đến mốc, rà soát tuần, tích bù)

- Đã xây: nút Mức 1, 2, 3 (thẻ có thêm ô Phiên bản vừa), thanh "x/y điểm · a/b việc"; Tích bù hôm qua; dòng "Đã đến mốc" mở bốn câu SRBAI và hai lựa chọn Chuyển sang Nhịp sống, Rèn tiếp 30 ngày; thẻ Rà soát tuần (17 giờ Chủ nhật đến hết thứ Hai) có gợi ý sau hai tuần liền.
- Migration `habit_levels_reviews`: cột `habits.level_2`, `habit_logs.level`, bảng `habit_reviews` (chỉ đọc cho chủ tài khoản, ghi qua `mutate` loại `habit-review`). Tệp quay lại `super_day_back_to_public.sql` đã thêm `habit_reviews`.
- Kiểm thử: `npm test`, `npm run test:db` hai luồng, Playwright có thêm `lat-2.spec`.
- Còn lại: lát 3 chuỗi nhắc đúng giờ (kể cả nhắc tối Chủ nhật mở rà soát); màn chi tiết thói quen P1.9 với biểu đồ mức tự động theo tuần.

## 13/12/2026 14:00: Hôm nay mới, lát 1 (ba việc ngang nhau, hai ô thói quen)

- Anh trả lời bảy câu ở trang phác thảo (https://claude.ai/artifact/5DidXdNwY2D87k5EgqALnG) và bảo triển khai. SPEC đã ghi các quyết định ở bảng "Quyết định đã chốt", đoạn "Sửa ngày 13/12/2026 14:00" trước P1.1 và mục Lịch sử thay đổi.
- Đã xây: ba việc quan trọng ngang nhau (nhãn "Ba việc quan trọng", tiến độ x/3, ăn mừng khi xong hết việc đã đặt; câu "nếu… thì…" cũ chỉ hiện khi việc 1 đã có sẵn); Hành trình tính trên cả ba việc. Hai ô Thói quen rèn luyện và Nhịp sống (điện thoại hai thẻ, từ 1180 điểm ảnh hai cột). Trang Danh sách thói quen có ô tích, mục Chờ, ba ô sức chứa. Độ khó Dễ, Vừa, Khó (cột `difficulty`), mốc 30, 66, 100 (cột `target_days`), giới hạn việc khó (cột `max_hard`, mặc định 2), "Ngày N/mốc" và thanh tiến tới mốc.
- Migration `habit_difficulty_target`: thêm ba cột, gán độ khó cho thói quen đang có theo tên (anh đồng ý ở câu 6), thay hàm `apply_lifestyle_mutation` để kiểm giới hạn việc khó ngay trong database.
- Kiểm thử: `npm test`, `npm run test:db` (hai luồng), Playwright toàn bộ 80 bài. Hai tệp `habits.spec`, `rhythm-today.spec` thay bằng `hom-nay-moi.spec`; `today-one-plus-two.spec` đổi thành `today-ba-viec.spec`.
- Còn lại (lát 2, anh đã duyệt hướng): ba mức làm có điểm (thêm `level_2`), màn đến mốc hỏi bốn câu mức tự động rồi gợi ý chuyển, rà soát tối Chủ nhật, tích bù hôm qua.

## 13/12/2026: lát 1 hướng A1, Nhịp sống chia theo buổi, hai tầng sức

- Anh chọn hướng A1 sau nghiên cứu kiểm chứng hai vòng (báo cáo https://claude.ai/artifact/Y9bGvfUAyGd9kEdEMiWZyy). SPEC đã ghi ba điểm vênh (P1.1 bốn vùng, P1.10 chia theo buổi, chuỗi sáng tích một chạm).
- Đã xây: vùng `rhythm` (Việc nhẹ trong nhịp), cột `part_of_day`, `day_order`; khối Hôm nay chia Sáng, Trong ngày, Tối với dòng nền mờ và dòng Nghỉ hôm nay; nút "?" giải thích; hộp Thêm vào nhịp sống xếp theo buổi, 12 mẫu (thêm Hơi thở tỏa sáng, Thiền tầm nhìn, Ra ánh sáng); tự tạo hỏi nhẹ hay khó, khe đầy không còn ngõ cụt.
- Kiểm thử: `npm test`, `npm run test:db` (hai luồng), Playwright toàn bộ. Ảnh: thư mục dự án `super-day/lat-1-nhip-song/`.
- Còn lại (chờ anh duyệt): lát 2 (ngày lỡ không nhấn chuỗi đứt, mục tiêu tuần có ngày dự phòng, rà soát tối Chủ nhật đo mức tự động, tốt nghiệp, bảng `habit_reviews`), lát 3 (chuỗi nhắc đúng giờ).

## 13/12/2026: chuyển ngăn super_day ĐÃ CHẠY trên Supabase thật

- 7:01 chạy migration chuyển ngăn (phiên bản 20261213000142); thêm super_day vào Data API, Exposed schemas; gộp PR 31.
- 7:23 Edge Function reminders bản 6 (đọc super_day). Khóa GitHub `SUPABASE_ACCESS_TOKEN` cũ bị Supabase từ chối (401); anh tạo khóa mới `github-super-day` (chỉ Edge Functions đọc và ghi, dự án Cá Nhân), hết hạn khoảng 13/3/2027.
- 9:01 đã chạy `supabase/pending/drop_public_bridge.sql` (phiên bản 20261213020114) và `supabase/pending/cron_log_cleanup.sql` (20261213020138, lịch `super-day-cron-log-cleanup` 03:17 UTC). Hai tệp giữ trong pending vì kiểm thử chạy chúng sau migration.
- Sau khi xóa lớp nối: iPhone và Windows gọi REST đều 200, cron 200. Bản sao: `sao_luu.*_truoc_doi_ngan`, `sao_luu.ham_truoc_doi_ngan`, xóa khi anh thấy ổn.
- Bảng, hàm `gp_*` là của web app gia phả (luồng riêng), không thuộc Super Day.

## 12/12/2026 21:30: chuyển Super Day sang ngăn riêng super_day (kế hoạch)

- Luật riêng việc này: không chạy SQL thật khi anh chưa duyệt từng tệp. Không đụng `content_*` (Super Content) và `gp_*` cùng kho ảnh `gp_photos` (ứng dụng khác, chưa rõ của ai).
- Tệp: `supabase/migrations/20261213000142_move_to_super_day_schema.sql` (chuyển + sao lưu vào `sao_luu.*_truoc_doi_ngan` + lớp nối tạm), `supabase/pending/drop_public_bridge.sql` (xóa lớp nối, chạy sau khoảng 7 ngày), `supabase/pending/cron_log_cleanup.sql` (dọn nhật ký cron, giữ 7 ngày), `supabase/rollback/super_day_back_to_public.sql` (quay lại).
- Mã: `src/lib/api.js` và `supabase/functions/reminders/index.ts` thêm `db: { schema: 'super_day' }`. Lịch cron `super-day-reminders` chỉ gọi URL Edge Function, không trỏ tên bảng, nên không phải đổi.
- Kiểm thử: `npm run test:db` có hai luồng (chuyển, lớp nối, xóa lớp nối; và chuyển rồi quay lại chạy lại toàn bộ kiểm thử cũ trên public). `npm test` 62/62, Playwright 82/82 (ca mới kiểm mọi yêu cầu REST mang ngăn super_day).
- Thứ tự chạy: (1) SQL chuyển; (2) thêm super_day vào Exposed schemas; (3) gộp PR (đăng ứng dụng và Edge Function); (4) kiểm bản thật; (5) sau khoảng 7 ngày xóa lớp nối. Không gộp PR trước bước 1 và 2.

## 12/12/2026 20:20: duyệt và xuất bản 58 câu chuyện còn lại

- Anh cho phép kiểm chứng, sửa và xuất bản nốt 58 bài. Đã đọc đối chiếu cả 58 bài với nguồn. Sửa 13 chỗ: DL-31 (Simon Coencas không bị đưa đến Buchenwald; ông bị buộc về Paris, 1942 bị giam ở Drancy, người thân bị sát hại ở Auschwitz, theo trang Lascaux của Bộ Văn hóa Pháp), DL-18 (moai phần lớn quay lưng ra biển), DL-23 (phù điêu khoảng 2.500 mét vuông), DN-26 (Meitner nhận tiến sĩ năm 1906), cùng chữ lặp ở DL-18, DL-19, DN-02, DN-04, DN-06, DN-14.
- Migration `20261212131742_publish_remaining_daily_stories.sql` (đã chạy trên Supabase thật): sửa nội dung, đặt 58 bài `published`, `visible_from = 2026-12-13`. Bài hôm nay 12/12 vẫn là DN-15. Vòng quay mới 64 ngày, 63 ngày kiểm thử không trùng bài nào.
- Migration `20261212131822_daily_stories_typographic_dashes.sql`: ứng dụng hiện chữ thô, nên đổi `---` thành `—` và `--` thành `–` trong tiêu đề, phụ đề và thân bài.
- Bản sao trước khi sửa: `sao_luu.daily_stories_truoc_duyet_58` (64 dòng). Xóa khi anh thấy ổn.
- Lưu ý: hàm `daily_story_for_date` chỉ lọc theo `visible_from`, không lọc `publication_status`. Ràng buộc `daily_story_publication_requires_review` vẫn bảo đảm bài đã xuất bản có ngày kiểm chứng.

## 12/12/2026 19:56: bỏ Việc nhỏ khỏi Hôm nay, cân thanh điều hướng, câu chuyện lặp

- Hôm nay chỉ còn Việc số 1 và Nhịp sống; việc nhỏ đã có trong ngày vẫn hiện dưới "Việc nhỏ còn lại". Ngày cũ mở từ Hành trình vẫn đủ ô 2 và 3.
- Thanh điều hướng điện thoại chia 4 cột (trước còn 5 cột nên lệch trái).
- Câu chuyện ngày mới lặp vì chỉ có 6 bài đã xuất bản (3 danh nhân, 3 địa danh), vòng quay 6 ngày. 58 bài còn là bản thảo chờ kiểm chứng (đủ nội dung và nguồn, ảnh chưa duyệt quyền). Cách chọn bài không lỗi; thiếu bài đã duyệt.

## Đợt A, 12/12/2026: Nhịp sống trong màn Hôm nay

Anh thấy bản đợt 2, 3 chưa ổn: Nếp sống là mục riêng và chưa thêm được thói quen. Kế hoạch đổi sang xây theo lát dùng được (đợt A, B, C, xem SPEC Lịch sử thay đổi 18:14). Nhánh đợt A gồm luôn mã đợt 3 (PR 27), nên gộp PR đợt A thay cho PR 27.

### Đã làm
- Migration `20261212113055_habit_logs.sql`: bảng `habit_logs` (một dòng mỗi thói quen mỗi ngày, trạng thái full, tiny, missed, kept, lapsed; xóa theo thói quen) và loại `habit-log` trong RPC `mutate` (status rỗng là bỏ tích, không tích ngày sau hôm nay, trạng thái phải hợp kiểu xây hay bỏ).
- Khối "Nhịp sống hôm nay" giữa Việc số 1 và việc nhỏ: tích một chạm, bấm lại để bỏ tích, tỉ lệ tuần (mẫu số là ngày có lịch từ thứ Hai, kể từ ngày vào khe, hôm nay chỉ tính khi đã tích; bản nhỏ và giữ được tính đạt).
- "Thêm thói quen" mở bộ mẫu 9 thói quen (theo danh sách trong SPEC; khe đầy thì vào Hàng chờ; không thêm trùng tên) và "Tự tạo" ba bước.
- Thanh điều hướng bốn mục; trang Quản lý nhịp sống (đường dẫn `?view=habits`) mở từ khối, có nút quay về Hôm nay.
- Kiểm thử: `npm test` 62/62, `npm run test:db` đạt, Playwright 82 ca (thêm `tests/ui/rhythm-today.spec.mjs`, có ca mất mạng khi tích). Ảnh ở thư mục dự án `super-day/dot-a/`.

### Còn lại
- Migration đợt A đã chạy lên Supabase thật ngày 12/12/2026 lúc 18:30 (anh cho toàn quyền với GitHub và Supabase của Super Day), phiên bản 20261212113055. Trước khi chạy đã lưu định nghĩa hàm cũ vào `sao_luu.ham_truoc_dot_a`. Sau khi chạy: 76 việc, 34 ngày không đổi (so mã băm); thử tạo thói quen và tích bằng tài khoản thật rồi hoàn tác, không để lại dòng nào.
- Đợt B: màn chi tiết thói quen (điểm làm 6 tuần, điểm tự động), nghi thức tối Chủ nhật với 4 câu SRBAI, gợi ý tốt nghiệp, câu hỏi "Hôm qua điều gì cản trở?" (P1.4, P1.6, P1.7, P1.9).
- Đợt C: chuỗi nhắc đúng giờ (P1.5, P1.8).

## P1 đợt 3, 12/12/2026: màn Nếp sống ba vùng, thẻ thói quen năm ô, số khe

### Đã làm
- Migration `20261212014342_lifestyle_habits.sql`: hai bảng mới `lifestyle_settings` (số khe tối đa 1 đến 3, mặc định 3, cùng các ngưỡng để dành cho đợt 4) và `habits` (tên, kiểu xây hoặc bỏ, vùng slot/foundation/queue, thứ tự, năm ô của thẻ, ngày trong tuần, ngày vào khe). Cả hai chỉ cho ứng dụng đọc; mọi lần ghi đi qua RPC `mutate` với bốn loại mới `habit`, `habit-delete`, `habit-order`, `lifestyle`. Không đổi bảng cũ.
- Màn Nếp sống thật: ba vùng Khe đang xây, Nền đã có, Hàng chờ; khe trống hiện "Khe trống"; khe đầy thì nút "Đưa vào khe" bị khóa kèm lời giải thích; hàng chờ đổi thứ tự bằng nút lên, xuống.
- Thẻ thói quen năm ô: Tín hiệu, Phiên bản đầy đủ, Phiên bản nhỏ nhất cho ngày tệ, Niềm vui ngay lúc làm, Lý do sâu; chọn ngày trong tuần; kiểu xây hoặc bỏ; xóa có hỏi lại.
- Cài đặt có mục "Nếp sống" chọn 2 khe hoặc 3 khe; không cho giảm dưới số thói quen đang ở khe.
- Kiểm thử: `npm test` 61/61, `npm run test:db` đạt, `npx playwright test` 75/75 (thêm `tests/ui/habits.spec.mjs`, có ca mất mạng rồi gửi lại). Ảnh ở thư mục dự án `super-day/p1-dot-3/`.

### Còn lại
- Migration đợt 3 đã chạy lên Supabase thật ngày 12/12/2026 lúc 8:43 (anh đồng ý), phiên bản 20261212014342. Trước khi chạy đã kiểm hàm `mutate` trên Supabase khớp bản đợt 2 và lưu định nghĩa cũ vào `sao_luu.ham_mutate_truoc_p1_dot3`. Sau khi chạy: 76 việc, 34 ngày không đổi (so mã băm), thử ghi bằng tài khoản thật rồi hủy, không để lại dòng nào.
- Điểm 66 ngày, nhãn "đang hình thành", "gần thành nền" và gợi ý tốt nghiệp làm ở đợt 4.

## P1 đợt 2, 12/12/2026: màn Hôm nay "1 + 2" và thanh điều hướng năm mục

### Đã làm
- SPEC.md ghi bốn quyết định anh chốt lúc 7:48 (chuỗi nhắc thay ba lời nhắc cũ, "1 + 2" thay câu ở P1.1, Windows cài qua Edge, chuỗi nhắc hẹn trước với OneSignal).
- Migration `20261212011008_today_one_plus_two.sql`: thêm `tasks.if_then` và `tasks.remind_time`, hai ràng buộc CHECK, cập nhật RPC `mutate` (nhận hai trường mới, chuyển ngày giữ Việc số 1 ở ô 1). Chỉ thêm cột, không đổi dữ liệu cũ.
- Hôm nay: ô 1 là Việc số 1 (đậm, có ô "nếu… thì…"), ô 2 và 3 là Việc nhỏ hoặc lời nhắc, có nút chuông chọn giờ nhắc. Ăn mừng và "Một ngày trọn vẹn" dựa trên Việc số 1.
- Hành trình: tỉ lệ chính là số ngày xong Việc số 1 trên số ngày có Việc số 1; việc nhỏ báo riêng.
- Thanh điều hướng năm mục: Hôm nay, Nếp sống, Hành trình, Giai đoạn, Ý tưởng. Nếp sống tạm là trang giới thiệu ba vùng (đợt 3 làm thật).
- Kiểm thử: `npm test` 59/59, `npm run test:db` đạt, `npx playwright test` 70/70 (thêm `tests/ui/today-one-plus-two.spec.mjs` cho ba ca nghiệm thu). Ảnh ở thư mục dự án `super-day/p1-dot-2/`.

### Còn lại
- Migration đã chạy lên Supabase thật ngày 12/12/2026 lúc 8:10 (anh đồng ý), phiên bản 20261212011008. Bản sao bảng `tasks` và `days` trước khi chạy nằm ở schema riêng `sao_luu` (76 việc, 34 ngày), không mở cho ứng dụng; xóa khi anh thấy ổn.
- Giờ nhắc của việc nhỏ mới được lưu, chưa gửi thông báo (đợt 5). Lời nhắc sáng trong Edge Function vẫn nói "ba việc" cho đến đợt 5.
- Lỗi B0 (nhắc khi tắt màn hình): anh đang tự theo dõi trên iPhone thật, chưa có bằng chứng đã sửa.
- Chạy kiểm thử giao diện trong container Claude: đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium` và `npm run build` trước.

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
