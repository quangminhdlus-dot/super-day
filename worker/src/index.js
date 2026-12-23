// Máy chủ giọng nói riêng của Super Day (Cloudflare Worker).
// Nhận âm thanh hoặc văn bản từ trang Super Day, kiểm tra phiên đăng nhập Supabase,
// rồi gọi OpenAI. Không lưu âm thanh, bản chép hay dữ liệu nào trên máy chủ.
import { VoiceError, fail } from "./errors.js";
import { createVoiceLimiter, createVoiceService, MAX_AUDIO_BYTES } from "./voice.js";
import { createCoachLimiter, createCoachService } from "./coach.js";

const MAX_JSON_BYTES = 131072;
const MAX_COACH_BYTES = 90000;
const OPERATIONS = {
  "/api/voice/transcribe": "transcribe",
  "/api/voice/polish": "polish",
  "/api/voice/title": "title",
  "/api/voice/calendar_event": "calendar_event",
};

async function readBody(request, maximum) {
  if (Number(request.headers.get("content-length")) > maximum)
    throw fail("BODY_LIMIT", "Đoạn ghi quá lớn. Ghi từng đoạn tối đa 10 phút / 8 MB.", 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > maximum) throw fail("BODY_LIMIT", "Đoạn ghi vượt quá giới hạn tải lên.", 413);
  return bytes;
}

export async function authenticateSupabase(token, env, fetcher) {
  let response;
  try {
    response = await fetcher(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw fail("AUTH_NETWORK", "Chưa kiểm tra được phiên đăng nhập. Thử lại sau.", 503);
  }
  if (response.status === 401 || response.status === 403)
    throw fail("AUTH", "Phiên hết hạn. Đăng nhập lại.", 401);
  if (!response.ok) throw fail("AUTH_NETWORK", "Chưa kiểm tra được phiên đăng nhập. Thử lại sau.", 503);
  const user = await response.json().catch(() => null);
  if (!user?.id) throw fail("AUTH", "Phiên đăng nhập không hợp lệ.", 401);
  return user;
}

export function createHandler({ fetcher = (...args) => fetch(...args) } = {}) {
  const reserveVoice = createVoiceLimiter();
  const reserveCoach = createCoachLimiter();
  return async function handle(request, env) {
    const origin = request.headers.get("origin");
    const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    if (origin && allowed.includes(origin)) Object.assign(headers, { "Access-Control-Allow-Origin": origin, Vary: "Origin" });
    const reply = (status, data, extra = {}) =>
      new Response(data === null ? null : JSON.stringify(data), {
        status, headers: { ...headers, ...(data === null ? {} : { "Content-Type": "application/json" }), ...extra },
      });
    if (origin && !allowed.includes(origin)) return reply(403, { code: "ORIGIN", error: "Nguồn truy cập không được phép." });

    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS")
      return reply(204, null, { "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Max-Age": "86400" });
    if (pathname === "/health" && request.method === "GET")
      return reply(200, { service: "Super Day Voice", status: "ok", voice: { configured: Boolean(env.OPENAI_API_KEY) }, coach: { configured: Boolean(env.OPENAI_API_KEY) } });
    if (pathname === "/api/coach" && request.method === "POST") {
      // Trợ lý (23/12/2026): nhận số liệu đã tính sẵn, trả báo cáo và đề xuất. Không lưu gì trên máy chủ.
      const coachToken = request.headers.get("authorization")?.match(/^Bearer (\S{1,8192})$/)?.[1];
      if (!coachToken) return reply(401, { error: "Vui lòng đăng nhập." });
      let release, outcome = "ERROR";
      const began = Date.now();
      try {
        const user = await authenticateSupabase(coachToken, env, fetcher);
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw fail("BODY_JSON", "Cần dữ liệu JSON.", 415);
        const bytes = await readBody(request, MAX_COACH_BYTES);
        let input;
        try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { throw fail("BODY_JSON", "Dữ liệu không hợp lệ."); }
        release = reserveCoach(user.id);
        const coach = createCoachService({ key: env.OPENAI_API_KEY, model: env.OPENAI_COACH_MODEL || env.OPENAI_VOICE_EDIT_MODEL || undefined, effort: env.OPENAI_COACH_EFFORT || undefined, fetcher });
        const result = await coach.analyze(input, request.signal);
        outcome = "OK";
        return reply(200, result);
      } catch (error) {
        const safe = error instanceof VoiceError;
        outcome = safe ? error.code : "ERROR";
        if (!safe) console.error(JSON.stringify({ event: "coach_error", name: error?.name }));
        return reply(safe ? error.status : 503, safe ? { code: error.code, error: error.message } : { code: "SERVER_ERROR", error: "Máy chủ chưa hoàn tất yêu cầu." });
      } finally {
        release?.();
        console.info(JSON.stringify({ event: "coach_timing", outcome, ms: Date.now() - began }));
      }
    }
    const operation = OPERATIONS[pathname];
    if (!operation || request.method !== "POST") return reply(404, { error: "Không tìm thấy API." });

    const token = request.headers.get("authorization")?.match(/^Bearer (\S{1,8192})$/)?.[1];
    if (!token) return reply(401, { error: "Vui lòng đăng nhập." });
    let release, purpose = operation, outcome = "ERROR";
    const started = Date.now();
    try {
      const user = await authenticateSupabase(token, env, fetcher);
      release = reserveVoice(user.id, operation);
      const voice = createVoiceService({
        key: env.OPENAI_API_KEY,
        transcribeModel: env.OPENAI_TRANSCRIBE_MODEL || undefined,
        editModel: env.OPENAI_VOICE_EDIT_MODEL || undefined,
        fetcher,
      });
      const signal = request.signal;
      let result;
      if (operation === "transcribe") {
        const bytes = await readBody(request, MAX_AUDIO_BYTES);
        result = await voice.transcribe(bytes, request.headers.get("content-type") || "", signal);
      } else {
        if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
          throw fail("BODY_JSON", "Cần dữ liệu JSON.", 415);
        const bytes = await readBody(request, MAX_JSON_BYTES);
        let input;
        try { input = JSON.parse(new TextDecoder().decode(bytes)); }
        catch { throw fail("BODY_JSON", "Dữ liệu biên tập không hợp lệ."); }
        if (operation === "title") {
          // Super Day chỉ dùng tiêu đề ý tưởng và tách giai đoạn.
          if (!["idea", "roadmap"].includes(input?.purpose)) throw fail("VOICE_PURPOSE", "Loại tiêu đề chưa được hỗ trợ.");
          purpose = input.purpose;
          result = purpose === "roadmap"
            ? await voice.extractRoadmap(input.original, signal)
            : await voice.suggestIdeaTitle(input.original, signal);
        } else if (operation === "calendar_event") {
          result = await voice.extractCalendar(input?.original, input?.timezone, signal);
        } else result = await voice.polish(input?.original, signal);
      }
      outcome = "OK";
      return reply(200, result);
    } catch (error) {
      const safe = error instanceof VoiceError;
      outcome = safe ? error.code : "ERROR";
      if (!safe) console.error(JSON.stringify({ event: "voice_error", purpose, name: error?.name }));
      return reply(safe ? error.status : 503, safe
        ? { code: error.code, error: error.message }
        : { code: "SERVER_ERROR", error: "Máy chủ chưa hoàn tất yêu cầu." });
    } finally {
      release?.();
      // Chỉ ghi loại việc, kết quả và thời gian. Không ghi nội dung hay khóa.
      console.info(JSON.stringify({ event: "voice_timing", purpose, outcome, ms: Date.now() - started }));
    }
  };
}

const handle = createHandler();
export default { fetch: (request, env) => handle(request, env) };
