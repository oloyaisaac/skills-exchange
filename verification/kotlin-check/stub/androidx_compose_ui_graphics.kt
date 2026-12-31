package androidx.compose.ui.graphics
class Color(val value: Long) {
    /** Used to fade a scrim over a sheet's backdrop. */
    fun copy(alpha: Float): Color = this
    companion object { val White = Color(0xFFFFFFFF) }
}
