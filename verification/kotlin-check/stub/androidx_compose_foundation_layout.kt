package androidx.compose.foundation.layout
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
annotation class ExperimentalLayoutApi
object Arrangement { fun spacedBy(d: Dp) = this }
interface ColumnScope { fun Modifier.weight(f: Float): Modifier }
@Composable fun Column(modifier: Modifier = Modifier, verticalArrangement: Any? = null, content: @Composable ColumnScope.() -> Unit) {}
interface RowScope { fun Modifier.weight(f: Float): Modifier }
@Composable fun Row(modifier: Modifier = Modifier, verticalAlignment: Any? = null, horizontalArrangement: Any? = null, content: @Composable RowScope.() -> Unit) {}
@Composable fun Spacer(modifier: Modifier) {}
fun Modifier.fillMaxWidth() = this
fun Modifier.height(d: Dp) = this
fun Modifier.width(d: Dp) = this
// overloads without a discriminator, so the stub names the parameter type. Sheets that pass `bottom =` are
// checked against THIS signature, which preserves the property under test: the argument must be a Dp.
fun Modifier.weight(f: Float) = this
@ExperimentalLayoutApi @Composable fun FlowRow(horizontalArrangement: Any? = null, content: @Composable () -> Unit) {}

// Real Compose has two overloads that Kotlin keeps separate by @JvmName: padding(horizontal,vertical) and
// padding(start,top,end,bottom). Both are present here so every call site in the sheets resolves exactly as
// it will in the app.







// ONE function covering every named form the sheets use. Real Compose splits these across @JvmName
// overloads; Kotlin cannot declare two single-Dp overloads without one, and the property that matters for
// this check is that every argument is a Dp and every name exists.
fun Modifier.padding(
    start: Dp = 0.dp, top: Dp = 0.dp, end: Dp = 0.dp, bottom: Dp = 0.dp,
    horizontal: Dp = 0.dp, vertical: Dp = 0.dp
) = this
