package com.maximtomilin.draghandle

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class DragHandleModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("DragHandle")

    View(DragHandleView::class) {}
  }
}
