package androidx.compose.foundation.lazy
import androidx.compose.runtime.Composable
@Composable fun LazyColumn(verticalArrangement: Any? = null, content: LazyListScope.() -> Unit) {}
class LazyListScope { }
fun <T> LazyListScope.items(list: List<T>, key: ((T) -> Any)? = null, itemContent: @Composable (T) -> Unit) {}
