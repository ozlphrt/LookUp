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
  const upstreamUrl = `https://airlabs.co/api/v9/${suffix}`;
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
