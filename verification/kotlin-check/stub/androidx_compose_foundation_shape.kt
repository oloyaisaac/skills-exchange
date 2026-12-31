package androidx.compose.foundation.shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** GAP-007 AC4: rounded corners for the history rows, declared where the app imports them from. */
class RoundedCornerShape(val radius: Dp)
fun RoundedCornerShape(radius: Int): RoundedCornerShape = RoundedCornerShape(radius.toFloat().dp)
