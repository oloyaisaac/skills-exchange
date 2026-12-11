package androidx.compose.runtime
@Target(AnnotationTarget.FUNCTION, AnnotationTarget.PROPERTY_GETTER, AnnotationTarget.TYPE, AnnotationTarget.CLASS, AnnotationTarget.VALUE_PARAMETER)
annotation class Composable
annotation class Stable
interface MutableState<T> : State<T> { override var value: T }
fun <T> mutableStateOf(v: T): MutableState<T> = object : MutableState<T> { override var value: T = v }
interface State<T> { val value: T }
inline operator fun <T> State<T>.getValue(thisObj: Any?, property: kotlin.reflect.KProperty<*>): T = value
inline operator fun <T> MutableState<T>.setValue(thisObj: Any?, property: kotlin.reflect.KProperty<*>, v: T) { value = v }
fun <T> remember(calc: () -> T): T = calc()
fun <T> remember(key: Any?, calc: () -> T): T = calc()
fun LaunchedEffect(key: Any?, body: suspend () -> Unit) {}
fun LaunchedEffect(vararg keys: Any?, body: suspend () -> Unit) {}
interface CoroutineScope { }
fun rememberCoroutineScope(): kotlinx.coroutines.CoroutineScope = kotlinx.coroutines.CoroutineScope()
