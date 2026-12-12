/** Clamp a number into the inclusive `[min, max]` range. */
export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) {
    return min;
  }
  return Math.min(Math.max(value, min), max);
}

/** Clamp a feature value into the canonical `0..1` range. */
export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** Round a number to a fixed number of decimal places. */
export function round(value: number, decimals = 3): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
