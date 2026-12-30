import { requireNativeView } from 'expo';
import type { ReactNode } from 'react';

// Around something that can be dragged: a touch that starts in it never scrolls the screen.
// The native code is in modules/drag-handle.
const KeepTouch = requireNativeView<{ children: ReactNode }>('DragHandle');

export default KeepTouch;
