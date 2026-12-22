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
  const upstreamUrl = `https://hexdb.io/api/v1/${suffix}`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const upstream = await fetch(upstreamUrl, {
      headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
      signal: controller.signal,
    });
    if (!upstream.ok) {
      res.statusCode = 200;
      res.end(JSON.stringify({ found: false, data: null }));
      return;
    }
    const data = await upstream.json();
    res.statusCode = 200;
    res.end(JSON.stringify({ found: true, data }));
  } catch {
    res.statusCode = 200;
    res.end(JSON.stringify({ found: false, data: null }));
  } finally {
    clearTimeout(timer);
  }
}
