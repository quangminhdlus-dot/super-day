// Phiên âm thanh dùng chung của cả ứng dụng (17/12/2026).
// iPhone chỉ có một phiên âm thanh cho mỗi trang. Tiếng thao tác muốn kiểu "ambient" (gạt im lặng thì không kêu),
// còn ghi âm bắt buộc kiểu cho phép thu ("auto"); để "ambient" mà mở micro thì Safari từ chối với lỗi
// "AudioSession category is not compatible with audio capture". Vì vậy mọi chỗ đổi kiểu phiên đều đi qua đây:
// khi đang ghi âm thì micro giữ quyền, tiếng thao tác im hẳn và không được đổi kiểu phiên.
let captures = 0;
const listeners = new Set();

function setType(navigator, type) {
  try {
    const session = navigator?.audioSession;
    if (session && session.type !== type) session.type = type;
  } catch { /* Trình duyệt chưa hỗ trợ hoặc từ chối: im lặng. */ }
}

export function capturing() { return captures > 0; }

// Gọi trước khi phát tiếng thao tác. Trả về false khi đang ghi âm: lúc đó không được phát.
export function preferAmbient(navigator) {
  if (captures) return false;
  setType(navigator, 'ambient');
  return true;
}

// Gọi ngay trước getUserMedia. Trả về hàm nhả quyền, gọi bao nhiêu lần cũng chỉ nhả một lần.
export function holdCapture(navigator) {
  captures++;
  setType(navigator, 'auto');
  for (const fn of listeners) { try { fn(true); } catch { /* Không để âm thanh làm hỏng ghi âm. */ } }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    captures = Math.max(0, captures - 1);
    if (!captures) for (const fn of listeners) { try { fn(false); } catch { /* Im lặng. */ } }
  };
}

export function onCaptureChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
