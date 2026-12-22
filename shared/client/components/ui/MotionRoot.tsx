import type { ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { LITE_MODE } from '../../utils/perfMode';

/** Framer Motion settings for everything inside: less motion on weak hardware or when the system asks for it. */
export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion={LITE_MODE ? 'always' : 'user'}>{children}</MotionConfig>;
}
