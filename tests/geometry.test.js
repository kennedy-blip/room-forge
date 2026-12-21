import test from 'node:test';
import assert from 'node:assert/strict';
import { rectangle, polygonAreaMm2, areaSquareMeters, validateOrthogonalPolygon } from '../src/engine/geometry.js';

test('rectangle produces four integer-millimeter corners', () => {
  assert.deepEqual(rectangle(4000, 3000), [[0,0],[4000,0],[4000,3000],[0,3000]]);
});
test('room area is calculated from polygon geometry', () => {
  assert.equal(polygonAreaMm2(rectangle(4000, 3000)), 12_000_000);
  assert.equal(areaSquareMeters(rectangle(4000, 3000)), 12);
});
test('orthogonal polygon rejects diagonal edges', () => {
  assert.throws(() => validateOrthogonalPolygon([[0,0],[4000,0],[3000,3000],[0,3000]]), /horizontal or vertical/);
});
test('orthogonal polygon rejects zero-length edges', () => {
  assert.throws(() => validateOrthogonalPolygon([[0,0],[0,0],[4000,3000],[0,3000]]), /zero length/);
});
test('orthogonal polygon rejects self intersections', () => {
  assert.throws(() => validateOrthogonalPolygon([[0,0],[4000,0],[4000,3000],[2000,3000],[2000,-1000],[0,-1000]]), /self-intersects/);
});
