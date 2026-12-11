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
  assert.deepEqual(await response.json(), { service: 'Super Day Voice', status: 'ok', voice: { configured: true } });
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
