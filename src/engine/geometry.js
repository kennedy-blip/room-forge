export const GRID_MM = 100;
export const MAX_COORDINATE_MM = 1_000_000;

export function positiveInteger(value, label = 'value') {
  if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError(`${label} must be a positive safe integer`);
  return value;
}

export function rectangle(widthMm, depthMm, xMm = 0, yMm = 0) {
  positiveInteger(widthMm, 'width');
  positiveInteger(depthMm, 'depth');
  if (![xMm, yMm].every(Number.isSafeInteger)) throw new TypeError('Coordinates must be integer millimeters');
  if (Math.abs(xMm) > MAX_COORDINATE_MM || Math.abs(yMm) > MAX_COORDINATE_MM) throw new RangeError('Coordinates exceed project limits');
  return [[xMm, yMm], [xMm + widthMm, yMm], [xMm + widthMm, yMm + depthMm], [xMm, yMm + depthMm]];
}

export function polygonAreaMm2(points) {
  validateOrthogonalPolygon(points);
  let twiceArea = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    twiceArea += x1 * y2 - x2 * y1;
  }
  return Math.abs(twiceArea) / 2;
}

export function validateOrthogonalPolygon(points) {
  if (!Array.isArray(points) || points.length < 4) throw new RangeError('A room needs at least four vertices');
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 2 || b.length !== 2 ||
        !a.every(Number.isSafeInteger) || !b.every(Number.isSafeInteger)) throw new TypeError('Vertices must use integer millimeters');
    if (a[0] === b[0] && a[1] === b[1]) throw new RangeError('Room edges cannot have zero length');
    if (a[0] !== b[0] && a[1] !== b[1]) throw new RangeError('Room edges must be horizontal or vertical');
  }
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      if (segmentsIntersect(points[i], points[(i + 1) % points.length], points[j], points[(j + 1) % points.length])) {
        throw new RangeError('Room boundary self-intersects');
      }
    }
  }
  if (polygonAreaMm2Unchecked(points) === 0) throw new RangeError('Room area must be greater than zero');
  return true;
}

function polygonAreaMm2Unchecked(points) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(sum) / 2;
}

function between(v, a, b) { return v >= Math.min(a, b) && v <= Math.max(a, b); }
function segmentsIntersect(a, b, c, d) {
  if (a[0] === b[0] && c[0] === d[0]) return a[0] === c[0] && Math.max(Math.min(a[1], b[1]), Math.min(c[1], d[1])) < Math.min(Math.max(a[1], b[1]), Math.max(c[1], d[1]));
  if (a[1] === b[1] && c[1] === d[1]) return a[1] === c[1] && Math.max(Math.min(a[0], b[0]), Math.min(c[0], d[0])) < Math.min(Math.max(a[0], b[0]), Math.max(c[0], d[0]));
  const v = a[0] === b[0] ? [a, b, c, d] : [c, d, a, b];
  return v[0][0] === v[1][0] && v[2][1] === v[3][1] && between(v[0][0], v[2][0], v[3][0]) && between(v[2][1], v[0][1], v[1][1]);
}

export function areaSquareMeters(points) { return polygonAreaMm2(points) / 1_000_000; }
export function formatMeters(mm, decimals = 2) { return (mm / 1000).toFixed(decimals) + ' m'; }
export function bounds(points) {
  validateOrthogonalPolygon(points);
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...ys) - Math.min(...ys) };
}

export function wallAreaSquareMeters(points, heightMm) {
  validateOrthogonalPolygon(points);
  positiveInteger(heightMm, 'wall height');
  let perimeter = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    perimeter += Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  }
  return perimeter * heightMm / 1_000_000;
}

export function materialQuantity(areaM2, coveragePerUnit, wasteFraction = 0) {
  if (!Number.isFinite(areaM2) || areaM2 < 0) throw new RangeError('Area must be a non-negative number');
  if (!Number.isFinite(coveragePerUnit) || coveragePerUnit <= 0) throw new RangeError('Coverage must be greater than zero');
  if (!Number.isFinite(wasteFraction) || wasteFraction < 0 || wasteFraction > 1) throw new RangeError('Waste fraction must be between zero and one');
  return Math.ceil((areaM2 * (1 + wasteFraction)) / coveragePerUnit);
}

export function furnitureFitsRoom(item, points) {
  validateOrthogonalPolygon(points);
  for (const key of ['xMm', 'yMm', 'widthMm', 'depthMm']) {
    if (!Number.isSafeInteger(item[key])) throw new TypeError(`Furniture ${key} must be an integer millimeter value`);
  }
  if (item.widthMm <= 0 || item.depthMm <= 0) return false;
  const box = bounds(points);
  return item.xMm >= box.x && item.yMm >= box.y &&
    item.xMm + item.widthMm <= box.x + box.width &&
    item.yMm + item.depthMm <= box.y + box.depth;
}
