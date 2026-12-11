package androidx.compose.ui.unit
data class Dp(val value: Float) { operator fun times(f: Float) = Dp(value * f) }
val Int.dp: Dp get() = Dp(this.toFloat())
val Float.dp: Dp get() = Dp(this)
val Int.dp0: Dp get() = Dp(0f)

val Int.sp: TextUnit get() = TextUnit(this.toFloat())
data class TextUnit(val value: Float) { companion object { val Unspecified = TextUnit(0f) } }
