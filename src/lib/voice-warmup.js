// The voice service runs on Render's free tier, which sleeps after 15 idle minutes and needs about a
// minute to start. Waking it when Super Day opens or returns to the foreground hides that delay
// before the person records. Only the public health endpoint is called: no audio or credentials.
export function createVoiceWarmup(baseUrl, { fetcher = (...args) => fetch(...args), now = () => Date.now(), online = () => navigator.onLine, minGap = 5 * 60 * 1000 } = {}) {
  let last = -Infinity;
  let sleeping;
  try { sleeping = new URL(baseUrl).hostname.endsWith('.onrender.com'); } catch { sleeping = false; }
  return function wake() {
    if (!sleeping || !online() || now() - last < minGap) return false;
    last = now();
    fetcher(`${baseUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(70000) }).catch(() => {});
    return true;
  };
}
