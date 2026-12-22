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
  const subpath = rawUrl.replace(/^\/api\/airlabs\/?/, '');
  const upstreamUrl = `https://airlabs.co/api/v9/${subpath}`;
  res.setHeader('Content-Type', 'application/json');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
      signal: controller.signal,
    });
    const text = await upstream.text();
    res.statusCode = upstream.status;
    res.end(text);
  } catch {
    res.statusCode = 502;
    res.end(JSON.stringify({ error: 'AirLabs upstream timeout' }));
  } finally {
    clearTimeout(timer);
  }
}
