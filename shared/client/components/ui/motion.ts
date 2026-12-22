/**
 * The one entrance spec for the whole site. Every page-level reveal uses
 * these values so nothing feels faster or slower than anything else.
 *
 *  - ENTER: duration + easing of a single element fading/rising in
 *  - ENTER_Y: rise distance in px
 *  - STAGGER: gap between consecutive elements in a sequence
 *
 * Modals, toasts and menus answer a click and intentionally use the
 * quicker POP spec instead.
 */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;
export const ENTER = { duration: 0.45, ease: EASE_OUT };
export const ENTER_Y = 12;
export const STAGGER = 0.07;
export const POP = { duration: 0.2, ease: EASE_OUT };

/** Transition for the n-th element of an entrance sequence. */
export const enterAt = (index = 0) => ({ ...ENTER, delay: index * STAGGER });
