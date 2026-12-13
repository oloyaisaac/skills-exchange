package androidx.compose.foundation
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
interface ScrollState
@Composable fun rememberScrollState(): ScrollState = object : ScrollState {}
fun Modifier.verticalScroll(state: ScrollState): Modifier = this
/** GAP-007 AC4: the border type actually imported by the sheets (`androidx.compose.foundation.BorderStroke`). */
class BorderStroke(val width: Dp, val color: Color)
