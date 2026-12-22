function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const rawUrl = req.url || '';
  const subpath = rawUrl.replace(/^\/api\/opensky\/?/, '');
  const upstreamUrl = `https://opensky-network.org/api/${subpath}`;
  res.setHeader('Content-Type', 'application/json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
      signal: controller.signal,
    });
    const text = await upstream.text();
    if (upstream.ok) {
      res.setHeader('Cache-Control', 's-maxage=8, stale-while-revalidate=10');
    } else if (upstream.status === 429) {
      const retryAfter = upstream.headers.get('retry-after');
      if (retryAfter) res.setHeader('Retry-After', retryAfter);
    }
    res.statusCode = upstream.status;
    res.end(text);
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'OpenSky upstream timeout' }));
  } finally {
    clearTimeout(timer);
  }
}
