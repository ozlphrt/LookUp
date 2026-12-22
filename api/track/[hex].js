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

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=20, stale-while-revalidate=30');

  const rawUrl = req.url || '';
  const hexRaw = rawUrl.replace(/^\/api\/track\/?/, '').split('?')[0].trim().toLowerCase();
  if (!/^[0-9a-f]{4,8}$/.test(hexRaw)) {
    res.statusCode = 200;
    res.end(JSON.stringify({ found: false, source: null, data: null }));
    return;
  }

  const sub = hexRaw.slice(-2);
  const candidates = [
    {
      url: `https://globe.adsb.lol/data/traces/${sub}/trace_full_${hexRaw}.json`,
      source: 'adsb.lol',
    },
    {
      url: `https://globe.adsb.lol/data/traces/${sub}/trace_recent_${hexRaw}.json`,
      source: 'adsb.lol',
    },
    {
      url: `https://opensky-network.org/api/tracks/all?icao24=${encodeURIComponent(hexRaw)}&time=0`,
      source: 'opensky',
    },
  ];

  for (const candidate of candidates) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const upstream = await fetch(candidate.url, {
        headers: { 'User-Agent': 'LookUpFlightPWA/1.0' },
        signal: controller.signal,
      });
      if (!upstream.ok) continue;
      const data = await upstream.json();
      if (!data || typeof data !== 'object') continue;
      const hasPoints =
        (Array.isArray(data.trace) && data.trace.length > 0) ||
        (Array.isArray(data.path) && data.path.length > 0);
      if (hasPoints) {
        res.statusCode = 200;
        res.end(JSON.stringify({ found: true, source: candidate.source, data }));
        return;
      }
    } catch {
      // try next candidate
    } finally {
      clearTimeout(timer);
    }
  }

  res.statusCode = 200;
  res.end(JSON.stringify({ found: false, source: null, data: null }));
}
