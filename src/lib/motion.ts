import type { MotionProps, Transition } from 'framer-motion';

/** Single spring used across the whole app. */
export const spring: Transition = { type: 'spring', stiffness: 450, damping: 22, mass: 0.8 };

/** Tactile response for buttons / chips: lift on hover, squish on tap. */
export const tactile: Pick<MotionProps, 'whileHover' | 'whileTap' | 'transition'> = {
  whileHover: { y: -2 },
  whileTap: { scale: 0.94 },
  transition: spring,
};

/** Modal / dropdown entrance with a slight overshoot (~210ms). */
export const popIn: Pick<MotionProps, 'initial' | 'animate' | 'exit'> = {
  initial: { opacity: 0, scale: 0.92 },
  animate: { opacity: 1, scale: [0.92, 1.03, 1], transition: { duration: 0.21, ease: 'easeOut' } },
  exit: { opacity: 0, scale: 0.95, transition: { duration: 0.12, ease: 'easeIn' } },
};

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
