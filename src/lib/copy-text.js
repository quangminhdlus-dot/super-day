// Chép chữ ra ngoài ứng dụng. Phải gọi ngay trong lần chạm: iPhone chỉ cho ghi vào bộ nhớ tạm khi đang có thao tác của người dùng.
export async function copyText(text, { doc = document, clipboard = globalThis.navigator?.clipboard } = {}) {
  try { await clipboard.writeText(text); return true; } catch { return selectAndCopy(text, doc); }
}

// Cách cũ, cho lúc trình duyệt không có hoặc từ chối Clipboard API.
function selectAndCopy(text, doc) {
  const before = doc.activeElement, field = doc.createElement('textarea');
  field.value = text;
  field.readOnly = true; // Không bật bàn phím iPhone.
  field.setAttribute('aria-hidden', 'true');
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;font-size:16px';
  (doc.querySelector('dialog[open]') || doc.body).append(field); // Ngoài hộp đang mở thì không chọn được chữ.
  try {
    field.focus({ preventScroll: true });
    field.setSelectionRange(0, text.length);
    return doc.execCommand('copy');
  } catch { return false; } finally {
    field.remove();
    before?.focus?.({ preventScroll: true });
  }
}
