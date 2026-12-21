import unittest
from room_engine.geometry import rectangle, polygon_area_mm2, area_square_meters, validate_orthogonal_polygon

class GeometryTests(unittest.TestCase):
    def test_rectangle_and_area(self):
        points = rectangle(4000, 3000)
        self.assertEqual(points, [[0, 0], [4000, 0], [4000, 3000], [0, 3000]])
        self.assertEqual(polygon_area_mm2(points), 12_000_000)
        self.assertEqual(area_square_meters(points), 12.0)
    def test_diagonal_edge_rejected(self):
        with self.assertRaisesRegex(ValueError, "horizontal or vertical"):
            validate_orthogonal_polygon([[0, 0], [4000, 0], [3000, 3000], [0, 3000]])
    def test_zero_edge_rejected(self):
        with self.assertRaisesRegex(ValueError, "zero length"):
            validate_orthogonal_polygon([[0, 0], [0, 0], [4000, 3000], [0, 3000]])

if __name__ == "__main__":
    unittest.main()
