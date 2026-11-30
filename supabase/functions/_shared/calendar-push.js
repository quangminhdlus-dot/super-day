const notifications = 'https://api.onesignal.com/notifications';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function deliverCalendarJob(job, { appId, key, appUrl, fetcher = fetch, now = Date.now }) {
  const headers = { Authorization: `Key ${key}`, 'Content-Type': 'application/json' };
  let providerId = job.provider_id;
  if (!providerId) {
    const timeLeft = Date.parse(job.scheduled_at) - now();
    if (timeLeft <= 0) return { status: 'expired', provider_id: null };
    const url = new URL(appUrl);
    url.searchParams.set('view', 'journey');
    url.searchParams.set('panel', 'calendar');
    const body = `Sau ${job.reminder_offset} phút: ${job.title}`;
    const response = await fetcher(`${notifications}?c=push`, {
      method: 'POST', headers, signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ app_id: appId, include_aliases: { external_id: [job.user_id] }, target_channel: 'push',
        headings: { en: 'Lịch trình Super Day', vi: 'Lịch trình Super Day' }, contents: { en: body, vi: body },
        url: url.href, send_after: job.scheduled_at, idempotency_key: job.id, ttl: 600 }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) throw Error('provider_create');
    if (result.id === '' || (Array.isArray(result.errors) && result.errors.some(error => /not subscribed|no active subscription/i.test(error))))
      return { status: job.wanted ? 'no_device' : 'cancelled', provider_id: null };
    if (!uuid.test(result.id)) throw Error('provider_result');
    providerId = result.id;
  }
  if (job.wanted) return { status: 'scheduled', provider_id: providerId };
  try {
    const response = await fetcher(`${notifications}/${providerId}?app_id=${encodeURIComponent(appId)}`, {
      method: 'DELETE', headers, signal: AbortSignal.timeout(12000),
    });
    if ((response.ok && (await response.json()).success === true) || response.status === 404)
      return { status: 'cancelled', provider_id: providerId };
  } catch { /* Keep the provider ID so cancellation can be retried without creating a message. */ }
  return { status: 'failed', provider_id: providerId };
}

export async function processCalendarPush(db, credentials, owner, retry = false) {
  if (owner && retry) {
    const reset = await db.rpc('retry_calendar_device', { p_owner: owner });
    if (reset.error) throw reset.error;
  }
  for (let batch = 0; batch < (owner ? 3 : 2); batch++) {
    const { data, error } = await db.rpc('claim_calendar_push', { p_owner: owner, p_retry: retry && batch === 0 });
    if (error) throw error;
    if (!data?.length) return;
    // Limit each batch of provider requests. Persist the outcome under the lease
    // without overwriting a newer edit that may have cleared the wanted flag.
    for (let i = 0; i < data.length; i += 8) await Promise.all(data.slice(i, i + 8).map(async job => {
      let result;
      try { result = await deliverCalendarJob(job, credentials); }
      catch { result = { status: 'failed', provider_id: job.provider_id }; }
      const delay = result.status === 'failed' ? Math.min(3600000, 15000 * 2 ** Math.min(job.attempts, 8)) : 0;
      const { error } = await db.from('calendar_push_jobs').update({ ...result, lease_id: null, lease_until: null,
        next_attempt_at: new Date(Date.now() + delay).toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', job.id).eq('lease_id', job.lease_id);
      if (error) throw error;
    }));
  }
}
