/** Scroll-driven motion shared by the map's car and the evening sky. */

export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Smoothstep: pull away gently, arrive gently. */
export const ease = (t: number) => t * t * (3 - 2 * t);

/** Share of the gap closed per frame: the motion coasts instead of jumping with each scroll tick. */
export const FOLLOW = 0.12;

/**
 * How far a box has travelled through the screen, eased: 0 while its centre is low on the screen, ½ when it is
 * centred and 1 as it leaves at the top.
 */
export function passage(box: DOMRect, vh = window.innerHeight) {
  const centre = box.top + box.height / 2;
  return ease(clamp((vh * 0.92 - centre) / (vh * 0.84)));
}
