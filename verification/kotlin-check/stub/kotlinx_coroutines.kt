package kotlinx.coroutines
interface CoroutineScope
fun CoroutineScope(): CoroutineScope = object : CoroutineScope {}
fun CoroutineScope.launch(body: suspend CoroutineScope.() -> Unit) {}
