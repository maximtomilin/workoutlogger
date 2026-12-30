import type { ReactNode } from 'react';

// Only Android needs help, see KeepTouch.android.tsx. In a browser "touch-action" does this.
export default function KeepTouch({ children }: { children: ReactNode }) {
  return children;
}
