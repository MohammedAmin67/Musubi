/**
 * The Musubi mark is the (2,3) torus-knot projected to 2D, a trefoil. The hero's 3D
 * object is the same knot, so logo and scene read as one idea: a knot that ties things together.
 */
export function trefoilPath(size = 64, steps = 180): string {
  const half = size / 2;
  const scale = (half * 0.9) / 3.05;
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = half + (Math.sin(t) + 2 * Math.sin(2 * t)) * scale;
    const y = half + (Math.cos(t) - 2 * Math.cos(2 * t)) * scale;
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`;
  }
  return `${d}Z`;
}
