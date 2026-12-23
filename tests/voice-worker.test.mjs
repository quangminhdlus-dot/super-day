// Kiểm thử máy chủ giọng nói riêng (worker/). OpenAI và Supabase được giả lập, không tốn tiền.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../worker/src/index.js';

const ORIGIN = 'https://quangminhdlus-dot.github.io';
const env = {
  ALLOWED_ORIGINS: ORIGIN,
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_test',
  OPENAI_API_KEY: 'sk-test',
  OPENAI_TRANSCRIBE_MODEL: 'gpt-transcribe',
  OPENAI_VOICE_EDIT_MODEL: 'gpt-6.1-terra',
};
const text = value => ({ status: 'completed', output: [{ content: [{ type: 'output_text', text: value }] }] });

function fakeFetch(openai = {}) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/auth/v1/user')) {
      const token = new Headers(init.headers).get('authorization');
      return token === 'Bearer good'
        ? Response.json({ id: '11111111-1111-1111-1111-111111111111' })
        : Response.json({ msg: 'bad jwt' }, { status: 401 });
    }
    const path = String(url).replace('https://api.openai.com/v1/', '');
    const reply = openai[path];
    if (typeof reply === 'function') return reply(init);
    if (reply instanceof Response) return reply;
    return Response.json(reply ?? {});
  };
  return { fetcher, calls };
}
const post = (path, body, { token = 'good', type = 'application/json', origin = ORIGIN } = {}) =>
  new Request(`https://super-day-voice.example.workers.dev${path}`, {
    method: 'POST',
    headers: { ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': type, ...(origin && { Origin: origin }) },
    body: type === 'application/json' ? JSON.stringify(body) : body,
  });
const m4a = size => { const bytes = new Uint8Array(size); bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70], 0); return bytes; };

test('health check answers without credentials and reports configuration', async () => {
  const handle = createHandler(fakeFetch());
  const response = await handle(new Request('https://x.workers.dev/health'), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { service: 'Super Day Voice', status: 'ok', voice: { configured: true }, coach: { configured: true } });
});

test('only the Super Day site may call the service', async () => {
  const handle = createHandler(fakeFetch());
  const blocked = await handle(post('/api/voice/polish', { original: 'a' }, { origin: 'https://evil.example' }), env);
  assert.equal(blocked.status, 403);
  const preflight = await handle(new Request('https://x.workers.dev/api/voice/transcribe', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), ORIGIN);
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
});

test('requests without a valid Supabase session are rejected before OpenAI is called', async () => {
  const { fetcher, calls } = fakeFetch();
  const handle = createHandler({ fetcher });
  assert.equal((await handle(post('/api/voice/polish', { original: 'a' }, { token: null }), env)).status, 401);
  const expired = await handle(post('/api/voice/polish', { original: 'a' }, { token: 'expired' }), env);
  assert.equal(expired.status, 401);
  assert.equal(calls.filter(c => c.url.includes('openai')).length, 0);
  const auth = calls.find(c => c.url.endsWith('/auth/v1/user'));
  assert.equal(new Headers(auth.init.headers).get('apikey'), 'sb_publishable_test');
});

test('transcribe forwards the recording to OpenAI with Vietnamese and returns the transcript', async () => {
  let form;
  const { fetcher } = fakeFetch({ 'audio/transcriptions': async init => { form = init.body; return Response.json({ text: '  Xin chào buổi sáng  ' }); } });
  const handle = createHandler({ fetcher });
  const response = await handle(post('/api/voice/transcribe', m4a(5000), { type: 'audio/mp4;codecs=mp4a.40.2' }), env);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { original: 'Xin chào buổi sáng' });
  assert.equal(response.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal(form.get('model'), 'gpt-transcribe');
  assert.deepEqual(form.getAll('languages[]'), ['vi']);
  assert.equal(form.get('file').name, 'recording.m4a');
  assert.equal(form.get('file').size, 5000);
});

test('transcribe rejects oversized or mislabeled audio without calling OpenAI', async () => {
  const { fetcher, calls } = fakeFetch();
  const handle = createHandler({ fetcher });
  const big = await handle(post('/api/voice/transcribe', m4a(8 * 1024 * 1024 + 1), { type: 'audio/mp4' }), env);
  assert.equal(big.status, 413);
  const fake = await handle(post('/api/voice/transcribe', new Uint8Array(100), { type: 'audio/webm' }), env);
  assert.equal(fake.status, 415);
  assert.equal(calls.filter(c => c.url.includes('openai')).length, 0);
});

test('polish, idea title and roadmap use the same models and reply shapes as before', async () => {
  const bodies = [];
  const { fetcher } = fakeFetch({ responses: async init => {
    const body = JSON.parse(init.body); bodies.push(body);
    if (body.text?.format?.name === 'spoken_roadmap_boundaries')
      return Response.json(text(JSON.stringify({ status: 'ready', phases: [{ title: 'Chuẩn bị', start: 'đầu tiên' }, { title: 'Làm', start: 'sau đó' }] })));
    if (body.max_output_tokens === 100) return Response.json(text('Ý tưởng buổi sáng'));
    return Response.json(text('Hôm nay, tôi dậy sớm.'));
  } });
  const handle = createHandler({ fetcher });
  assert.deepEqual(await (await handle(post('/api/voice/polish', { original: 'hôm nay tôi dậy sớm' }), env)).json(), { polished: 'Hôm nay, tôi dậy sớm.' });
  assert.deepEqual(await (await handle(post('/api/voice/title', { original: 'ý tưởng', purpose: 'idea' }), env)).json(), { title: 'Ý tưởng buổi sáng', purpose: 'idea' });
  const roadmap = await (await handle(post('/api/voice/title', { original: 'Đầu tiên chuẩn bị. Sau đó làm.', purpose: 'roadmap' }), env)).json();
  assert.equal(roadmap.purpose, 'roadmap');
  assert.equal(roadmap.status, 'ready');
  assert.deepEqual(roadmap.phases.map(p => p.note), ['Đầu tiên chuẩn bị.', 'Sau đó làm.']);
  assert.ok(bodies.every(b => b.model === 'gpt-6.1-terra' && b.store === false));
  const other = await handle(post('/api/voice/title', { original: 'x' }), env);
  assert.equal(other.status, 400);
});

test('calendar extraction keeps the account timezone and validates against the transcript', async () => {
  const { fetcher } = fakeFetch({ responses: Response.json(text(JSON.stringify({
    title: 'Họp nhóm', datePhrase: 'ngày mai', timePhrase: '9 giờ sáng', location: '', note: '', multiple: false, ambiguous: false,
  }))) });
  const handle = createHandler({ fetcher });
  const result = await (await handle(post('/api/voice/calendar_event', { original: 'Ngày mai 9 giờ sáng họp nhóm', timezone: 'Asia/Ho_Chi_Minh' }), env)).json();
  assert.equal(result.purpose, 'calendar_event');
  assert.equal(result.status, 'ready');
  assert.equal(result.event.time, '09:00');
  assert.equal(result.event.timezone, 'Asia/Ho_Chi_Minh');
});

test('OpenAI failures map to the error codes the Super Day client already understands', async () => {
  for (const [status, code, httpStatus] of [[429, 'VOICE_QUOTA', 429], [400, 'VOICE_MODEL', 502], [500, 'VOICE_API', 502]]) {
    const { fetcher } = fakeFetch({ responses: new Response('{"error":"secret details"}', { status }) });
    const response = await createHandler({ fetcher })(post('/api/voice/polish', { original: 'xin chào' }), env);
    assert.equal(response.status, httpStatus);
    const data = await response.json();
    assert.equal(data.code, code);
    assert.doesNotMatch(JSON.stringify(data), /secret details/);
  }
  const missing = await createHandler(fakeFetch())(post('/api/voice/polish', { original: 'xin chào' }), { ...env, OPENAI_API_KEY: '' });
  assert.equal((await missing.json()).code, 'VOICE_CONFIG');
});

test('each account is limited to 30 uses of one kind per hour', async () => {
  const { fetcher } = fakeFetch({ responses: () => Response.json(text('Xin chào.')) });
  const handle = createHandler({ fetcher });
  for (let i = 0; i < 30; i++) assert.equal((await handle(post('/api/voice/polish', { original: 'xin chào' }), env)).status, 200);
  const limited = await handle(post('/api/voice/polish', { original: 'xin chào' }), env);
  assert.equal(limited.status, 429);
  assert.equal((await limited.json()).code, 'VOICE_LIMIT');
});

// Trợ lý (23/12/2026): nhận số liệu đã tính sẵn, trả báo cáo đã lọc; không gọi AI thật.
const H1 = '11111111-aaaa-4aaa-8aaa-000000000001', H2 = '11111111-aaaa-4aaa-8aaa-000000000002';
const facts = { today: '2026-12-23', scope: 'all', habits: [{ id: H1, name: 'Vận động 30 phút' }, { id: H2, name: 'Đọc sách' }], waiting: [] };
const aiReport = (extra = {}) => ({
  summary: 'Vận động đang đi xuống: điểm 7 ngày 4,3, thấp hơn 6,1.', strengths: ['Đọc sách đều, 30 ngày 8,1.'],
  problems: [{ title: 'Vận động thấp', evidence: 'Điểm 7 ngày 4,3', habit_id: H1, severity: 'high' }, { title: 'Bịa', evidence: 'x', habit_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', severity: 'weird' }],
  actions: [
    { type: 'set_tiny_version', habit_id: H1, title: 'Bản nhỏ: đi bộ 5 phút', why: 'Điểm 7 ngày 4,3', text: 'Đi bộ 5 phút quanh nhà', number: null, part: null, days: null, to: null },
    { type: 'set_difficulty', habit_id: H2, title: 'Hạ độ khó', why: 'x', text: null, number: 9, part: null, days: null, to: null },
    { type: 'delete_everything', habit_id: H1, title: 'Xóa hết', why: 'x', text: null, number: null, part: null, days: null, to: null },
    { type: 'move', habit_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', title: 'Chuyển thói quen lạ', why: 'x', text: null, number: null, part: null, days: null, to: 'queue' },
    { type: 'set_days', habit_id: H1, title: 'Tập T2, T4, T6', why: 'x', text: null, number: null, part: null, days: [6, 4, 2, 4, 9], to: null },
  ],
  question: 'Điều gì khiến chiều thứ Sáu khó tập?', answer: null, ...extra,
});
const aiReply = report => Response.json({ status: 'completed', output: [{ content: [{ type: 'output_text', text: JSON.stringify(report) }] }] });

test('coach needs a signed-in user', async () => {
  const handle = createHandler(fakeFetch());
  assert.equal((await handle(post('/api/coach', { facts }, { token: null }), env)).status, 401);
  assert.equal((await handle(post('/api/coach', { facts }, { token: 'bad' }), env)).status, 401);
});

test('coach sends computed facts with strict schema and returns only valid, owned suggestions', async () => {
  let sent;
  const { fetcher } = fakeFetch({ responses: init => { sent = JSON.parse(init.body); return aiReply(aiReport()); } });
  const handle = createHandler({ fetcher });
  const response = await handle(post('/api/coach', { mode: 'review', facts }), env);
  assert.equal(response.status, 200);
  const { report, model } = await response.json();
  assert.equal(model, 'gpt-6.1-terra');
  assert.equal(sent.store, false);
  assert.equal(sent.reasoning.effort, 'low');
  assert.equal(sent.text.format.strict, true);
  assert.ok(sent.input.includes(H1) && sent.input.includes('Vận động 30 phút'));
  assert.ok(sent.instructions.includes('Không chẩn đoán'));
  assert.equal(report.problems.length, 2);
  assert.equal(report.problems[1].habit_id, null, 'unknown habit id is dropped');
  assert.equal(report.problems[1].severity, 'medium', 'unknown severity falls back');
  assert.deepEqual(report.actions.map(a => a.type), ['set_tiny_version', 'set_days'], 'invalid, unknown and foreign-habit actions are filtered out');
  assert.deepEqual(report.actions[1].days, [2, 4, 6]);
});

test('coach question mode needs a question and keeps the answer', async () => {
  const { fetcher } = fakeFetch({ responses: () => aiReply(aiReport({ answer: 'Vì chiều thứ Sáu bạn hay mệt.', summary: '' })) });
  const handle = createHandler({ fetcher });
  assert.equal((await handle(post('/api/coach', { mode: 'ask', question: '  ', facts }), env)).status, 400);
  const response = await handle(post('/api/coach', { mode: 'ask', question: 'Vì sao thứ Sáu tôi bỏ tập?', facts }), env);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).report.answer, 'Vì chiều thứ Sáu bạn hay mệt.');
});

test('coach refuses missing, oversized or empty facts', async () => {
  const handle = createHandler(fakeFetch());
  assert.equal((await handle(post('/api/coach', {}), env)).status, 400);
  assert.equal((await handle(post('/api/coach', { facts: { habits: [], waiting: [] } }), env)).status, 400);
  const big = { ...facts, habits: [{ id: H1, name: 'x'.repeat(70000) }] };
  assert.equal((await handle(post('/api/coach', { facts: big }), env)).status, 413);
});

test('coach maps provider failures to safe messages without forwarding provider text', async () => {
  for (const [status, code] of [[429, 'COACH_QUOTA'], [400, 'COACH_MODEL'], [500, 'COACH_API']]) {
    const { fetcher } = fakeFetch({ responses: () => Response.json({ error: { message: 'secret user data ' + H1 } }, { status }) });
    const response = await createHandler({ fetcher })(post('/api/coach', { facts }), env);
    const body = await response.json();
    assert.equal(body.code, code);
    assert.ok(!JSON.stringify(body).includes('secret'));
  }
  const { fetcher } = fakeFetch({ responses: () => aiReply({ summary: '', strengths: [], problems: [], actions: [], question: null, answer: null }) });
  assert.equal((await createHandler({ fetcher })(post('/api/coach', { facts }), env)).status, 502);
});

test('coach allows one analysis at a time per account', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const { fetcher } = fakeFetch({ responses: async () => { await gate; return aiReply(aiReport()); } });
  const handle = createHandler({ fetcher });
  const first = handle(post('/api/coach', { facts }), env);
  await new Promise(resolve => setTimeout(resolve, 20));
  const second = await handle(post('/api/coach', { facts }), env);
  assert.equal(second.status, 429);
  release();
  assert.equal((await first).status, 200);
});
