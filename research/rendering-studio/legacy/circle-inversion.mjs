export function invertPoint({ x, y }       )               {
  const magnitudeSquared = x * x + y * y;
  return magnitudeSquared === 0 ? null : { x: x / magnitudeSquared, y: y / magnitudeSquared };
}

// The source circle is centered at (distance, 0), with distance > 0.
export function invertCircle(distance        , radius        )                 {
  const q = (distance - radius) * (distance + radius);
  return q === 0
    ? { kind: 'line', x: 1 / (2 * distance) }
    : { kind: 'circle', center: distance / q, radius: Math.abs(radius / q), q };
}

// Solve the implicit image equation for the branch that stays finite near q=0.
// Rationalizing the quadratic root avoids subtracting nearly equal numbers.
export function nearImageX(distance        , q        , y        )         {
  const constant = 1 + q * y * y;
  return constant / (distance + Math.sqrt(distance * distance - q * constant));
}
