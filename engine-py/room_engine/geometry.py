"""Deterministic orthogonal room geometry in integer millimeters."""
MAX_COORDINATE_MM = 1_000_000

def rectangle(width_mm, depth_mm, x_mm=0, y_mm=0):
    for value, label in ((width_mm, "width"), (depth_mm, "depth")):
        if type(value) is not int or value <= 0:
            raise ValueError(f"{label} must be a positive integer")
    if type(x_mm) is not int or type(y_mm) is not int:
        raise TypeError("Coordinates must be integer millimeters")
    if abs(x_mm) > MAX_COORDINATE_MM or abs(y_mm) > MAX_COORDINATE_MM:
        raise ValueError("Coordinates exceed project limits")
    return [[x_mm, y_mm], [x_mm + width_mm, y_mm], [x_mm + width_mm, y_mm + depth_mm], [x_mm, y_mm + depth_mm]]

def _area(points):
    return abs(sum(points[i][0] * points[(i + 1) % len(points)][1] - points[(i + 1) % len(points)][0] * points[i][1] for i in range(len(points)))) / 2

def _between(value, a, b):
    return min(a, b) <= value <= max(a, b)

def _intersects(a, b, c, d):
    if a[0] == b[0] and c[0] == d[0]:
        return a[0] == c[0] and max(min(a[1], b[1]), min(c[1], d[1])) < min(max(a[1], b[1]), max(c[1], d[1]))
    if a[1] == b[1] and c[1] == d[1]:
        return a[1] == c[1] and max(min(a[0], b[0]), min(c[0], d[0])) < min(max(a[0], b[0]), max(c[0], d[0]))
    vertical = (a, b, c, d) if a[0] == b[0] else (c, d, a, b)
    return vertical[0][0] == vertical[1][0] and vertical[2][1] == vertical[3][1] and _between(vertical[0][0], vertical[2][0], vertical[3][0]) and _between(vertical[2][1], vertical[0][1], vertical[1][1])

def validate_orthogonal_polygon(points):
    if not isinstance(points, (list, tuple)) or len(points) < 4:
        raise ValueError("A room needs at least four vertices")
    for index, a in enumerate(points):
        b = points[(index + 1) % len(points)]
        if not isinstance(a, (list, tuple)) or not isinstance(b, (list, tuple)) or len(a) != 2 or len(b) != 2 or any(type(v) is not int for v in (*a, *b)):
            raise TypeError("Vertices must use integer millimeters")
        if a == b:
            raise ValueError("Room edges cannot have zero length")
        if a[0] != b[0] and a[1] != b[1]:
            raise ValueError("Room edges must be horizontal or vertical")
    for i in range(len(points)):
        for j in range(i + 1, len(points)):
            if j == i + 1 or (i == 0 and j == len(points) - 1):
                continue
            if _intersects(points[i], points[(i + 1) % len(points)], points[j], points[(j + 1) % len(points)]):
                raise ValueError("Room boundary self-intersects")
    if _area(points) == 0:
        raise ValueError("Room area must be greater than zero")
    return True

def polygon_area_mm2(points):
    validate_orthogonal_polygon(points)
    return _area(points)

def area_square_meters(points):
    return polygon_area_mm2(points) / 1_000_000
