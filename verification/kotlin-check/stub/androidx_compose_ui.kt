package androidx.compose.ui
import androidx.compose.ui.unit.Dp
interface Modifier { companion object : Modifier }
fun Modifier.composed() = this
