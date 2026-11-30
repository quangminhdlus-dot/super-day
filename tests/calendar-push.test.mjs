import test from 'node:test';
import assert from 'node:assert/strict';
import { deliverCalendarJob } from '../supabase/functions/_shared/calendar-push.js';

const id = '88888888-8888-4888-8888-888888888888';
const provider = '77777777-7777-4777-8777-777777777777';
const current = new Date('2026-12-03T10:00:00Z');
const oneHour = { id, user_id: 'owner', wanted: true, reminder_offset: 60, title: 'Cuộc hẹn đi ăn tối', scheduled_at: '2026-12-03T11:00:00Z' };
const options = { appId: 'app', key: 'fixture', appUrl: 'https://app.example/super-day/', now: () => +current };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('OneSignal receives the exact two UTC timestamps and stable idempotency keys', async () => {
  const requests = [];
  const fetcher = async (url, request) => { requests.push([url, request.method, JSON.parse(request.body)]); return json({ id: provider }); };
  const quarterHour = { ...oneHour, id: '99999999-9999-4999-9999-999999999999', reminder_offset: 15, scheduled_at: '2026-12-03T11:45:00Z' };
  assert.deepEqual(await deliverCalendarJob(oneHour, { ...options, fetcher }), { status: 'scheduled', provider_id: provider });
  await deliverCalendarJob(quarterHour, { ...options, fetcher });
  await deliverCalendarJob(oneHour, { ...options, fetcher });
  assert.deepEqual(requests.map(([, method, body]) => [method, body.send_after, body.idempotency_key]), [
    ['POST', oneHour.scheduled_at, id], ['POST', quarterHour.scheduled_at, quarterHour.id], ['POST', oneHour.scheduled_at, id],
  ]);
  assert.deepEqual(requests[0][2].include_aliases, { external_id: ['owner'] });
});

test('past send times, missing devices and cancellation have distinct outcomes', async () => {
  const calls = [];
  const fetcher = async (url, request) => {
    calls.push([url, request.method]);
    return request.method === 'DELETE' ? json({ success: true }) : json({ id: '' });
  };
  assert.equal((await deliverCalendarJob({ ...oneHour, scheduled_at: current.toISOString() }, { ...options, fetcher })).status, 'expired');
  assert.equal(calls.length, 0);
  assert.equal((await deliverCalendarJob(oneHour, { ...options, fetcher })).status, 'no_device');
  assert.equal((await deliverCalendarJob({ ...oneHour, wanted: false, provider_id: provider }, { ...options, fetcher })).status, 'cancelled');
  assert.equal(calls[1][1], 'DELETE');
  assert.ok(calls[1][0].includes(provider));
});
