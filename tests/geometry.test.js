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


import { wallAreaSquareMeters, materialQuantity, furnitureFitsRoom } from '../src/engine/geometry.js';

test('gross wall area uses room perimeter and wall height', () => {
  assert.equal(wallAreaSquareMeters(rectangle(4000, 3000), 2700), 37.8);
});

test('material takeoff rounds up and includes the stated waste allowance', () => {
  assert.equal(materialQuantity(12, 2.2, 0.1), 6);
  assert.equal(materialQuantity(0, 10, 0.1), 0);
});

test('material takeoff rejects invalid coverage and waste factors', () => {
  assert.throws(() => materialQuantity(12, 0), /Coverage/);
  assert.throws(() => materialQuantity(12, 2, 1.2), /Waste/);
});

test('furniture placement must stay inside room bounds', () => {
  const room = rectangle(4000, 3000, 500, 500);
  assert.equal(furnitureFitsRoom({ xMm: 1000, yMm: 1000, widthMm: 1200, depthMm: 600 }, room), true);
  assert.equal(furnitureFitsRoom({ xMm: 4000, yMm: 1000, widthMm: 1200, depthMm: 600 }, room), false);
});

test('furniture placement rejects non-integer measurements', () => {
  assert.throws(() => furnitureFitsRoom({ xMm: 0, yMm: 0, widthMm: 2.5, depthMm: 500 }, rectangle(4000, 3000)), /integer millimeter/);
});
