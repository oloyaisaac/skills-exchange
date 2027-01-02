#!/usr/bin/env node
/**
 * R14: an upload's size limit must run while reading, not after reading.
 *
 * Both image uploads in `FirebaseService` used to look like this:
 *
 *     val bytes = resolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
 *     if (bytes.size > 10 * 1024 * 1024) return null
 *
 * The comparison is correct and completely useless. `readBytes()` has already materialised the file
 * in a `ByteArray` by the time it runs; the limit only decides whether that whole buffer gets
 * uploaded. The resource the check claims to protect -- memory -- has already been spent. A `Uri` is
 * answered by whatever content provider the user's file came from, so the size is not this app's to
 * assume, and on a low-memory device an unbounded read is an `OutOfMemoryError`, which cannot be
 * caught usefully and takes the process with it.
 *
 * The fix is a bounded read (`read(byteArray, offset, remaining)` until the limit or EOF), not a
 * metadata read: `available()` returns a *hint* and the original author was right to reject it, and
 * `OpenableColumns.SIZE` is missing for many providers and unverified for the rest.
 *
 * This guard is deliberately narrow. It flags `readBytes()` in a method that also compares
 * `bytes.size` against a constant -- the exact shape above -- and nothing else. A blanket ban on
 * `readBytes()` would be wrong: reading a small in-memory value is fine.
 *
 * Usage: node scripts/check_upload_size_bound.mjs [--selftest]
 */
import fs from "node:fs";

const SERVICE = "app/src/main/java/com/example/data/remote/FirebaseService.kt";

/**
 * Find functions that fully read a stream and only then compare its size.
 * @param {string} source Kotlin source
 * @returns {{line:number, fn:string}[]}
 */
export function audit(source) {
  const problems = [];
  const lines = source.split("\n");

  // Walk each `fun name(` and take its body by brace balance.
  const fnRe = /\bfun\s+(\w+)\s*\(/g;
  let match;
  while ((match = fnRe.exec(source)) !== null) {
    const open = source.indexOf("{", match.index);
    if (open === -1) continue;
    let depth = 0;
    let close = open;
    for (; close < source.length; close++) {
      if (source[close] === "{") depth++;
      else if (source[close] === "}") {
        depth--;
        if (depth === 0) break;
      }
    }
    const body = source.slice(open, close);
    if (!body.includes("readBytes()")) continue;

    // The defect is the ORDER: a size comparison against a constant, somewhere after the read.
    const readAt = body.indexOf("readBytes()");
    const guard = /\.size\s*[<>]=?\s*[\d_*\s+]*\d/.exec(body);
    if (guard === null) continue;
    if (guard.index <= readAt) continue; // checked before reading -- fine

    problems.push({
      line: source.slice(0, match.index).split("\n").length,
      fn: match[1],
    });
  }
  return problems;
}

// ---------------------------------------------------------------- selftest

function selftest() {
  const fails = [];
  const eq = (label, got, want) => {
    if (got !== want) fails.push(`${label}: expected ${want}, got ${got}`);
  };

  const afterRead = `
    suspend fun uploadProfilePhoto(userId: String, photoUri: Uri): String? {
        val bytes = context?.contentResolver?.openInputStream(photoUri)?.use { it.readBytes() } ?: return null
        if (bytes.size > 10 * 1024 * 1024) return null
        return null
    }`;
  eq("a check after readBytes is caught", audit(afterRead).length, 1);
  eq("and it names the function", audit(afterRead)[0].fn, "uploadProfilePhoto");

  const bounded = `
    private fun readImageBytesAtMost(uri: Uri, limit: Int): ByteArray? {
        val buffer = ByteArray(limit + 1)
        var total = 0
        while (total <= limit) {
            val read = stream.read(buffer, total, buffer.size - total)
            if (read <= 0) break
            total += read
        }
        return if (total > limit) null else buffer.copyOf(total)
    }`;
  eq("a bounded read is accepted", audit(bounded).length, 0);

  const unchecked = `
    suspend fun small(uri: Uri): ByteArray? {
        return stream?.use { it.readBytes() }
    }`;
  eq("readBytes with no size limit is not this defect", audit(unchecked).length, 0);

  const checkedFirst = `
    suspend fun careful(bytes: ByteArray): ByteArray? {
        if (bytes.size > 1024) return null
        return stream?.use { it.readBytes() }
    }`;
  eq("a size check before the read is not this defect", audit(checkedFirst).length, 0);

  if (fails.length) {
    for (const f of fails) console.error("  FAIL " + f);
    console.error(`check_upload_size_bound --selftest: ${fails.length} failed`);
    process.exit(1);
  }
  console.log("check_upload_size_bound --selftest: OK (after-read caught, bounded ok, unchecked ok, before-read ok)");
}

// ---------------------------------------------------------------- main

if (process.argv.includes("--selftest")) {
  selftest();
} else if (!fs.existsSync(SERVICE)) {
  console.error(`check_upload_size_bound: ${SERVICE} is missing`);
  process.exit(1);
} else {
  const source = fs.readFileSync(SERVICE, "utf8");
  const problems = audit(source);
  if (problems.length > 0) {
    for (const p of problems) {
      console.error(
        `  ${SERVICE}:${p.line} ${p.fn} reads the whole stream with readBytes() and only then compares ` +
          `its size — the allocation has already happened, so the limit bounds uploading, not memory. ` +
          `Read at most limit+1 bytes instead.`
      );
    }
    console.error(`\ncheck_upload_size_bound: ${problems.length} upload(s) with a size check that runs too late`);
    process.exit(1);
  }
  console.log("check_upload_size_bound: OK (no upload reads a whole stream before checking its size)");
}
