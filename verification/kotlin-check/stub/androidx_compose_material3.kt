package androidx.compose.material3
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.TextUnit

class ColorScheme { val error = Color(0); val primary = Color(0); val onSurface = Color(0)
    val onSurfaceVariant = Color(0); val onError = Color(0); val surface = Color(0) }
class Typography {
    val titleLarge = androidx.compose.ui.text.TextStyle(); val titleMedium = androidx.compose.ui.text.TextStyle()
    val titleSmall = androidx.compose.ui.text.TextStyle(); val bodyMedium = androidx.compose.ui.text.TextStyle()
    val bodySmall = androidx.compose.ui.text.TextStyle(); val labelMedium = androidx.compose.ui.text.TextStyle()
}
object MaterialTheme { val colorScheme = ColorScheme(); val typography = Typography() }

annotation class ExperimentalMaterial3Api
annotation class ExperimentalLayoutApi

interface SheetState
fun rememberModalBottomSheetState(skipPartiallyExpanded: Boolean = false): SheetState = object : SheetState {}

@Composable fun ModalBottomSheet(onDismissRequest: () -> Unit, sheetState: SheetState = rememberModalBottomSheetState(), content: @Composable () -> Unit) {}

@Composable fun Text(text: String, modifier: Modifier = Modifier, color: Color = Color(0),
    style: androidx.compose.ui.text.TextStyle = androidx.compose.ui.text.TextStyle(),
    fontWeight: FontWeight? = null, fontSize: TextUnit = 0.sp) {}

class ButtonColors
@Composable fun Button(onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true,
    colors: ButtonColors = ButtonColors(), content: @Composable () -> Unit) {}
@Composable fun OutlinedButton(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable () -> Unit) {}
@Composable fun TextButton(onClick: () -> Unit, modifier: Modifier = Modifier, content: @Composable () -> Unit) {}
@Composable fun FilterChip(selected: Boolean, onClick: () -> Unit, label: @Composable () -> Unit, modifier: Modifier = Modifier) {}
@Composable fun Icon(imageVector: Any, contentDescription: String?, modifier: Modifier = Modifier, tint: Color = Color(0)) {}
@Composable fun CircularProgressIndicator(modifier: Modifier = Modifier, strokeWidth: Dp = 2.dp, color: Color = Color(0)) {}
@Composable fun OutlinedTextField(value: String, onValueChange: (String) -> Unit, modifier: Modifier = Modifier,
    label: @Composable (() -> Unit)? = null, placeholder: @Composable (() -> Unit)? = null,
    enabled: Boolean = true, singleLine: Boolean = false, minLines: Int = 1, maxLines: Int = 1) {}

object ButtonDefaults {
    @Composable fun buttonColors(containerColor: Color) = ButtonColors()
}
