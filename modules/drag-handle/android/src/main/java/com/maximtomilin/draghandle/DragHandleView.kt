package com.maximtomilin.draghandle

import android.content.Context
import android.view.MotionEvent
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

// Keeps a touch that starts here away from the scroll view around it. JavaScript asks for the same,
// but its answer comes later than the first movement of a quick finger, and by then the scroll view
// has taken the touch. Android forgets this again when the next touch starts.
class DragHandleView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  override fun dispatchTouchEvent(event: MotionEvent): Boolean {
    if (event.actionMasked == MotionEvent.ACTION_DOWN) {
      parent?.requestDisallowInterceptTouchEvent(true)
    }
    return super.dispatchTouchEvent(event)
  }
}
