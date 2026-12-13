package androidx.compose.ui.text.font
class FontWeight private constructor(val weight: Int) {
    companion object { val Bold = FontWeight(700); val Medium = FontWeight(500); val ExtraBold = FontWeight(800) }
}
