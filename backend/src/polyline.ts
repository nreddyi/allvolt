export type Point = [lat: number, lng: number];

/** Google's compressed route format. */
export function decode(text: string): Point[] {
  const out: Point[] = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let shift = 0, value = 0, byte: number;
    do {
      byte = text.charCodeAt(i++) - 63;
      value |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (i < text.length) {
    lat += next();
    lng += next();
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

export function encode(points: Point[]): string {
  let out = "", pLat = 0, pLng = 0;
  const put = (delta: number) => {
    let v = delta < 0 ? ~(delta << 1) : delta << 1;
    while (v >= 32) {
      out += String.fromCharCode((32 | (v & 31)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  for (const [lat, lng] of points) {
    const a = Math.round(lat * 1e5), b = Math.round(lng * 1e5);
    put(a - pLat);
    put(b - pLng);
    pLat = a;
    pLng = b;
  }
  return out;
}

export function km(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Cut a route into pieces of about equal length. startShare is how far along the route a piece begins, 0 to 1. */
export function split(points: Point[], pieces: number): { points: Point[]; startShare: number; share: number }[] {
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1]! + km(points[i - 1]!, points[i]!));
  const total = along.at(-1)! || 1;
  const out = [];
  let from = 0;
  for (let p = 1; p <= pieces && from < points.length - 1; p++) {
    let to = p === pieces ? points.length - 1 : along.findIndex((d) => d >= (total * p) / pieces - 1e-6);
    to = Math.max(to, from + 1);
    out.push({ points: points.slice(from, to + 1), startShare: along[from]! / total, share: (along[to]! - along[from]!) / total });
    from = to;
  }
  return out;
}
