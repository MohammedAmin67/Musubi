import { useMemo } from 'react';
import { trefoilPath } from './knotPath';

interface LogoMarkProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/** pathLength=1 lets GSAP draw the stroke with a plain strokeDashoffset tween. */
export function LogoMark({ size = 32, strokeWidth = 2.2, className }: LogoMarkProps) {
  const d = useMemo(() => trefoilPath(64), []);
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true" className={className}>
      <path
        d={d}
        data-mark-stroke
        pathLength={1}
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
        strokeLinecap="butt"
        style={{ strokeDasharray: 1 }}
      />
    </svg>
  );
}
