function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
}

function getSuffix(req) {
  const parsed = new URL(req.url || '/', 'https://localhost');
  const subpath = (parsed.searchParams.get('path') || '').replace(/^\/+/, '');
  parsed.searchParams.delete('path');
  const qs = parsed.searchParams.toString();
  return `${subpath}${qs ? `?${qs}` : ''}`;
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const suffix = getSuffix(req);
  const upstreamUrl = `https://api.adsb.lol/${suffix}`;
  res.setHeader('Content-Type', 'application/json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  let lastStatus = 502;
  let lastRetryAfter = null;

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
      signal: controller.signal,
    });
    if (upstream.ok) {
      const text = await upstream.text();
      res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=10');
      res.statusCode = 200;
      res.end(text);
      return;
    }
    lastStatus = upstream.status;
    lastRetryAfter = upstream.headers.get('retry-after');
  } catch {
    // Fall through to adsb.fi fallback
  } finally {
    clearTimeout(timer);
  }

  const pointMatch = /^v2\/point\/([^/]+)\/([^/]+)\/([^/?]+)/.exec(suffix);
  const callsignMatch = /^v2\/callsign\/([^/?]+)/.exec(suffix);
  const fiUrl = pointMatch
    ? `https://opendata.adsb.fi/api/v2/lat/${pointMatch[1]}/lon/${pointMatch[2]}/dist/${pointMatch[3]}`
    : callsignMatch
      ? `https://opendata.adsb.fi/api/v2/callsign/${callsignMatch[1]}`
      : null;

  if (fiUrl) {
    const fiController = new AbortController();
    const fiTimer = setTimeout(() => fiController.abort(), 8000);
    try {
      const fiRes = await fetch(fiUrl, {
        headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
        signal: fiController.signal,
      });
      if (fiRes.ok) {
        const data = await fiRes.json();
        const normalized = {
          ac: Array.isArray(data.ac) ? data.ac : Array.isArray(data.aircraft) ? data.aircraft : [],
          now: data.now,
        };
        res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=10');
        res.statusCode = 200;
        res.end(JSON.stringify(normalized));
        return;
      }
      lastStatus = fiRes.status;
      lastRetryAfter = fiRes.headers.get('retry-after') || lastRetryAfter;
    } catch {
      // fall through
    } finally {
      clearTimeout(fiTimer);
    }
  }

  if (lastStatus === 429 && lastRetryAfter) {
    res.setHeader('Retry-After', lastRetryAfter);
  }
  res.statusCode = lastStatus;
  res.end(JSON.stringify({ error: `Upstream ADS-B error (${lastStatus})` }));
}
