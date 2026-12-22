import { getApiBase, isStaticHosted } from './apiTransport';

export interface GeocodeResult {
  label: string;
  sublabel: string;
  lat: number;
  lon: number;
}

interface NominatimItem {
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
}

export async function searchCities(
  query: string,
  signal?: AbortSignal
): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const baseUrl = isStaticHosted()
    ? 'https://nominatim.openstreetmap.org/search'
    : `${getApiBase()}/api/geocode/search`;
  const url = `${baseUrl}?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=1`;
  const res = await fetch(url, { signal });
  if (!res.ok) return [];

  const items = (await res.json()) as NominatimItem[];
  if (!Array.isArray(items)) return [];

  return items
    .map((item) => {
      const lat = Number(item.lat);
      const lon = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

      const label =
        item.name ||
        item.address?.city ||
        item.address?.town ||
        item.address?.village ||
        item.display_name?.split(',')[0] ||
        q;

      const subParts = [item.address?.state, item.address?.country].filter(Boolean);
      const sublabel =
        subParts.length > 0
          ? subParts.join(', ')
          : item.display_name?.split(',').slice(1, 3).join(',').trim() ?? '';

      return { label, sublabel, lat, lon };
    })
    .filter((r): r is GeocodeResult => r !== null);
}
