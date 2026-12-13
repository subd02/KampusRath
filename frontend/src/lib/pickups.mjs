export const radius = 200;
export const distance = (a, b) =>
  Math.hypot((a.lat - b.lat) * 111200, (a.lng - b.lng) * 104300);

export function nearestPickup(sites, { lat, lng }) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const position = { lat, lng };
  const closest = sites.reduce((best, site) =>
    !best || distance(site, position) < distance(best, position) ? site : best, null);
  return closest && distance(closest, position) <= radius ? { ...closest, lat, lng } : null;
}

export const mapLink = (point) =>
  'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(point.lat + ',' + point.lng);
