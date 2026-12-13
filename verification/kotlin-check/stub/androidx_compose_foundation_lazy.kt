package androidx.compose.foundation.lazy
import androidx.compose.runtime.Composable
// GAP-007 AC4: the real LazyColumn takes a modifier, and a bounded list needs one.
@Composable fun LazyColumn(modifier: androidx.compose.ui.Modifier = androidx.compose.ui.Modifier,
    verticalArrangement: Any? = null, content: LazyListScope.() -> Unit) {}
class LazyListScope { }
fun <T> LazyListScope.items(list: List<T>, key: ((T) -> Any)? = null, itemContent: @Composable (T) -> Unit) {}
