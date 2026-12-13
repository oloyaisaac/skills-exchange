package androidx.compose.foundation
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
interface ScrollState
@Composable fun rememberScrollState(): ScrollState = object : ScrollState {}
fun Modifier.verticalScroll(state: ScrollState): Modifier = this
