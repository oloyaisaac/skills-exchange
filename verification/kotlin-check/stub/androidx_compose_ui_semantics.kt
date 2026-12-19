package androidx.compose.ui.semantics
import androidx.compose.ui.Modifier
class SemanticsPropertyReceiver
var SemanticsPropertyReceiver.contentDescription: String
  get() = ""
  set(_) {}
fun Modifier.semantics(properties: SemanticsPropertyReceiver.() -> Unit): Modifier = this
