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
  const subpath = rawUrl.replace(/^\/api\/geocode\/?/, '');
  const upstreamUrl = `https://nominatim.openstreetmap.org/${subpath}`;
  res.setHeader('Content-Type', 'application/json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
      signal: controller.signal,
    });
    const text = await upstream.text();
    if (upstream.ok) {
      res.setHeader('Cache-Control', 's-maxage=86400');
    }
    res.statusCode = upstream.status;
    res.end(text);
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'Geocoding upstream timeout' }));
  } finally {
    clearTimeout(timer);
  }
}
