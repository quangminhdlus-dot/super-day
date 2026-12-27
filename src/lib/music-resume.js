// Phát lại nhạc sau khi ghi âm (27/12/2026), chỉ có trên iPhone.
// Safari ngắt nhạc của ứng dụng khác khi mở micro, và khi tắt micro thì không báo cho ứng dụng đó phát tiếp.
// Trang web không ra lệnh cho ứng dụng nhạc được, còn Phím tắt (iOS 27) thì không nhận thông báo của ứng dụng web.
// Vì vậy đi vòng qua Bark, ứng dụng nhận thông báo miễn phí: Super Day gọi Bark, Bark hiện thông báo,
// lệnh tự động "Khi nhận thông báo từ Bark" của Phím tắt bấm Phát.
// Mặc định tắt: trang web không biết trước đó có nhạc hay không, nên người dùng tự bật khi đang nghe.
import { capturing } from './audio-session.js';

const KEY = 'super-day:music-resume:v1';
// Ai có mã này cũng gửi được thông báo tới máy, nên chỉ giữ trên máy, không đưa lên tài khoản hay bản xuất dữ liệu.
const BARK_KEY = 'super-day:bark:v1';
// Chờ Safari nhả hẳn phiên âm thanh; gửi sớm hơn thì nhạc vừa phát có thể bị ngắt lại.
const RELEASE_MS = 500;
// Từ lúc gửi tới lúc nhạc phát là khoảng thông báo đang trên đường. Mở micro đúng lúc đó thì nhạc cướp mất micro.
const SETTLE_MS = 2500;
let timer = 0;
let sentAt = -Infinity;

const read = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const write = (key, value) => { try { localStorage.setItem(key, value); return true; } catch { return false; } };

export function musicResumeAvailable() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && navigator.standalone === true;
}
export function barkLinked() { return Boolean(read(BARK_KEY)); }
export function musicResumeOn() { return musicResumeAvailable() && barkLinked() && read(KEY) === 'on'; }
export function setMusicResume(on) {
  write(KEY, on && barkLinked() ? 'on' : 'off');
  return musicResumeOn();
}

// Bark cho sao chép cả đường dẫn lẫn câu lệnh, nên tìm mã ở bất cứ đâu trong chữ vừa dán.
export function barkKey(text) {
  return /https:\/\/api\.day\.app\/([A-Za-z0-9_-]{8,64})(?![A-Za-z0-9_-])/.exec(String(text || ''))?.[1] || '';
}

// Dán đường dẫn thì lưu, bật, rồi gửi thử ngay: nhạc đang dừng mà phát lại là cả chuỗi chạy.
export async function linkBark(text) {
  const key = barkKey(text);
  if (!key) return 'invalid';
  const before = read(BARK_KEY);
  if (!write(BARK_KEY, key)) return 'full';
  setMusicResume(true);
  const result = await send();
  // Mã sai thì trả lại mã cũ, không làm hỏng đường đang chạy.
  if (result === 'rejected') { write(BARK_KEY, before); if (!before) setMusicResume(false); }
  return result;
}

async function send() {
  sentAt = performance.now();
  const query = new URLSearchParams({ group: 'Super Day', sound: 'silence', isArchive: '1', ttl: '60', action: 'none' });
  try {
    const response = await fetch(`https://api.day.app/${read(BARK_KEY)}/${encodeURIComponent('Ghi xong')}/${encodeURIComponent('Phát lại nhạc')}?${query}`,
      { keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    return response.ok ? 'sent' : 'rejected';
  } catch { return 'unknown'; /* Mất mạng, hoặc đã gửi mà trình duyệt không cho đọc trả lời. */ }
}

// Gọi ngay trước khi mở micro: chờ nốt lần phát nhạc vừa gửi. Bình thường trả về ngay.
export async function musicSettled() {
  const left = sentAt + SETTLE_MS - performance.now();
  if (left > 0) await new Promise(resolve => setTimeout(resolve, left));
}

// Gọi sau khi micro đã thật sự mở rồi tắt.
export function resumeMusic() {
  clearTimeout(timer);
  if (!musicResumeOn()) return;
  timer = setTimeout(() => {
    // Đã bấm ghi tiếp: phát nhạc lúc này sẽ cắt ngang bản ghi mới. Lần tắt micro sau sẽ gửi.
    if (!capturing()) void send();
  }, RELEASE_MS);
}
