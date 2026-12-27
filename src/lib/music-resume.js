// Phát lại nhạc sau khi ghi âm (27/12/2026), chỉ có trên iPhone.
// Safari ngắt nhạc của ứng dụng khác khi mở micro, và khi tắt micro thì không báo cho ứng dụng đó phát tiếp.
// Trang web không ra lệnh cho ứng dụng nhạc được, nên ở đây chỉ gửi một thông báo ngay trên máy; lệnh tự động
// "Khi nhận thông báo từ Super Day" của ứng dụng Phím tắt (iOS 27) bắt lấy tiêu đề này rồi bấm Phát.
// Mặc định tắt: trang web không biết trước đó có nhạc hay không, nên người dùng tự bật khi đang nghe.
import { capturing } from './audio-session.js';

const KEY = 'super-day:music-resume:v1';
export const RESUME_TITLE = 'Ghi xong';
const TAG = 'super-day-music-resume';
// Chờ Safari nhả hẳn phiên âm thanh; gửi sớm hơn thì nhạc vừa phát có thể bị ngắt lại.
const RELEASE_MS = 500;
// Phím tắt đọc xong thông báo thì dọn đi để không dồn đống.
const CLEAR_MS = 5000;
// Từ lúc gửi thông báo tới lúc nhạc phát là khoảng Phím tắt đang chạy. Mở micro đúng lúc đó thì nhạc cướp mất micro.
const SETTLE_MS = 1500;
let timer = 0;
let sentAt = -Infinity;

// Gọi ngay trước khi mở micro: chờ nốt lần phát nhạc vừa gửi. Bình thường trả về ngay.
export async function musicSettled() {
  const left = sentAt + SETTLE_MS - performance.now();
  if (left > 0) await new Promise(resolve => setTimeout(resolve, left));
}

// Không lấy isIOS từ push.js: tệp đó đọc cấu hình của trang ngay khi nạp, kiểm thử bằng Node không có trang.
export function musicResumeAvailable() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.standalone === true && 'Notification' in window && 'serviceWorker' in navigator;
}

export function musicResumeOn() {
  try { return musicResumeAvailable() && Notification.permission === 'granted' && localStorage.getItem(KEY) === 'on'; } catch { return false; }
}

// Trả về trạng thái sau khi đổi. Gọi ngay trong cú chạm, vì iPhone chỉ cho hỏi quyền thông báo lúc đó.
export async function setMusicResume(on) {
  if (on && Notification.permission === 'default') await Notification.requestPermission();
  try { localStorage.setItem(KEY, on && Notification.permission === 'granted' ? 'on' : 'off'); } catch { /* Không lưu được thì coi như tắt. */ }
  return musicResumeOn();
}

// Gọi sau khi micro đã thật sự mở rồi tắt.
export function resumeMusic() {
  clearTimeout(timer);
  if (!musicResumeOn()) return;
  timer = setTimeout(async () => {
    // Đã bấm ghi tiếp: phát nhạc lúc này sẽ cắt ngang bản ghi mới. Lần tắt micro sau sẽ gửi.
    if (capturing()) return;
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration || capturing()) return;
      sentAt = performance.now();
      await registration.showNotification(RESUME_TITLE, { body: 'Phát lại nhạc', tag: `${TAG}-${Date.now()}`, silent: true });
      setTimeout(async () => {
        try { for (const item of await registration.getNotifications()) if (item.tag.startsWith(TAG)) item.close(); } catch { /* Thông báo tự nằm lại, không sao. */ }
      }, CLEAR_MS);
    } catch { /* Không để việc phát lại nhạc làm hỏng bản ghi. */ }
  }, RELEASE_MS);
}
