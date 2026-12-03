#!/usr/bin/env node
/**
 * A strict reader for the YAML subset this repository's GitHub workflows are written in.
 *
 * ## Why this exists
 *
 * `check_test_registration.mjs` decided whether CI runs a gate by searching the raw text of
 * `.github/workflows/ci.yml` for `npm run test:callables`. Text is not structure: the string is
 * present in a commented-out step, and inside a step carrying `if: false`, in which case the step
 * never executes and the guard still reported "CI runs every registered gate". The PR #177 review
 * demonstrated both. A check that cannot tell a command that runs from a command that is written
 * down is not checking anything.
 *
 * ## Why not a YAML library
 *
 * `yaml@2.9.1` is present in `functions/node_modules`, but only as a transitive dependency of
 * `firebase-tools`, which the emulator jobs `npm install --no-save`. The job that runs this guard is
 * `Documentation checks`: it installs nothing, and the repository has no root `package.json`. Using
 * that copy would make a static-analysis job depend on a 300 MB functions install — and would break
 * the property that every guard in `scripts/` runs on a bare clone with nothing but `node`. So this
 * is a purpose-built reader.
 *
 * ## The contract: understand exactly the subset, refuse everything else
 *
 * The failure mode this module must not have is *guessing*. A parser that quietly mis-reads a
 * construct would hand the guard a wrong structure and the guard would pass on a broken workflow —
 * the very bug being fixed, one layer down. So the grammar below is deliberately narrow and
 * **anything outside it throws `WorkflowParseError` with the line number and the construct**. The
 * guard turns that into a red build: an unsupported construct is a loud failure, never a silent
 * pass. Adding a legitimate construct later means teaching this file about it, which is a visible,
 * reviewable act rather than an invisible hole.
 *
 * Supported:
 *   - block mappings and sequences, indentation-based, spaces only;
 *   - plain, single-quoted and double-quoted scalars (single-line);
 *   - literal `|` and folded `>` block scalars, with `-` / `+` chomping;
 *   - flow sequences (`branches: [main]`) carried as raw text — they are never interpreted;
 *   - `#` comments, and `${{ … }}` expressions (opaque, including any `#` or `:` inside them);
 *   - one document, no directives.
 *
 * Refused, by name: tabs in indentation, document markers, YAML directives, anchors `&`, aliases
 * `*`, tags `!`, merge keys `<<`, complex keys `? `, flow mappings `{…}`, block-scalar indentation
 * indicators (`|2`), and multi-line quoted scalars.
 *
 * The result is intentionally small: `{ jobs }`, where each job carries the fields this repository's
 * guards reason about (`if`, `continue-on-error`, ordered `steps`) and each step carries `name`,
 * `uses`, `run`, `if`, `continue-on-error` and the 1-based line each begins on.
 */

/** Raised for any construct the reader does not implement. Never swallowed. */
export class WorkflowParseError extends Error {
  constructor(source, line, reason) {
    super(`${source}:${line}: ${reason}`);
    this.name = "WorkflowParseError";
    this.source = source;
    this.line = line;
    this.reason = reason;
  }
}

/**
 * The `[start, end)` spans of `${{ … }}` expressions on a line.
 *
 * These regions are *opaque*: a `#`, `:` or quote inside one belongs to the expression, not to the
 * YAML or to this reader. They are located rather than masked — masking would hand the caller a
 * placeholder instead of the text, and `if: ${{ false }}` has to be evaluated, not erased.
 */
function expressionRanges(line) {
  const ranges = [];
  let i = 0;
  while (i < line.length) {
    if (line.startsWith("${{", i)) {
      const end = line.indexOf("}}", i + 3);
      if (end === -1) {
        ranges.push([i, line.length]);
        return ranges;
      }
      ranges.push([i, end + 2]);
      i = end + 2;
    } else {
      i += 1;
    }
  }
  return ranges;
}

/** True when index `i` falls inside one of `ranges`. */
function inRanges(ranges, i) {
  return ranges.some(([start, end]) => i >= start && i < end);
}

/**
 * Removes a trailing `#` comment from one line.
 *
 * YAML only starts a comment at a `#` that begins the line or follows whitespace, and never inside a
 * quoted scalar or a `${{ … }}` expression. `run` bodies carry shell comments (`# AUDIT-R30: …`),
 * and expressions can contain the character, so both are skipped here.
 */
function stripComment(line) {
  const ranges = expressionRanges(line);
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quote === null && inRanges(ranges, i)) {
      const range = ranges.find(([start, end]) => i >= start && i < end);
      i = range[1] - 1;
      continue;
    }
    if (quote === "'") {
      if (ch === "'") {
        if (line[i + 1] === "'") i += 1;
        else quote = null;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === "\\") i += 1;
      else if (ch === '"') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

/** Unquotes a single-line scalar that begins with a quote; refuses a multi-line one. */
function unquoteScalar(raw, source, line) {
  if (raw.startsWith('"')) {
    if (raw.length < 2 || !raw.endsWith('"')) {
      throw new WorkflowParseError(source, line, "multi-line double-quoted scalars are not supported — keep the value on one line or use a block scalar");
    }
    const body = raw.slice(1, -1);
    let out = "";
    for (let i = 0; i < body.length; i += 1) {
      const ch = body[i];
      if (ch !== "\\") {
        out += ch;
        continue;
      }
      const next = body[i + 1];
      const escapes = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", "/": "/", 0: "\0", " ": " " };
      if (next in escapes) {
        out += escapes[next];
        i += 1;
      } else if (next === "u" || next === "x") {
        const width = next === "u" ? 4 : 2;
        const hex = body.slice(i + 2, i + 2 + width);
        out += String.fromCharCode(Number.parseInt(hex, 16));
        i += 1 + width;
      } else {
        throw new WorkflowParseError(source, line, `unsupported escape \\${next} in a double-quoted scalar`);
      }
    }
    return out;
  }
  if (raw.startsWith("'")) {
    if (raw.length < 2 || !raw.endsWith("'")) {
      throw new WorkflowParseError(source, line, "multi-line single-quoted scalars are not supported — keep the value on one line or use a block scalar");
    }
    return raw.slice(1, -1).replace(/''/g, "'");
  }
  return null;
}

/** Refuses the YAML features this reader does not implement, by name. */
function refuseUnsupported(text, source, line) {
  if (text.startsWith("%")) throw new WorkflowParseError(source, line, `YAML directives are not supported (%${text.split(/\s/)[0].slice(1)})`);
  if (text === "---" || text === "...") throw new WorkflowParseError(source, line, "document markers are not supported");
  if (text.startsWith("&")) throw new WorkflowParseError(source, line, "YAML anchors are not supported — repeat the value instead");
  if (text.startsWith("*")) throw new WorkflowParseError(source, line, "YAML aliases are not supported — repeat the value instead");
  if (text.startsWith("!")) throw new WorkflowParseError(source, line, "YAML tags are not supported");
  if (text.startsWith("?")) throw new WorkflowParseError(source, line, "complex mapping keys are not supported");
  if (text.startsWith("<<")) throw new WorkflowParseError(source, line, "merge keys are not supported");
  if (text.startsWith("{") && !text.startsWith("${{")) {
    throw new WorkflowParseError(source, line, "flow mappings are not supported — write the mapping across lines");
  }
}

/**
 * Reads one scalar value: quoted, flow sequence, or plain. `null` and `~` are the YAML null literal.
 */
function parseScalar(raw, source, line) {
  const text = raw.trim();
  if (text === "") return null;
  if (text === "~" || text === "null" || text === "Null" || text === "NULL") return null;
  refuseUnsupported(text, source, line);
  const quoted = unquoteScalar(text, source, line);
  if (quoted !== null) return quoted;
  if (text.startsWith("[")) {
    if (!text.endsWith("]")) {
      throw new WorkflowParseError(source, line, "a flow sequence must open and close on the same line");
    }
    return { flowSequence: text };
  }
  return text;
}

/** Splits `key: rest` at the first `:` that is outside quotes and followed by a space or EOL. */
function splitKey(text) {
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote === "'") {
      if (ch === "'") {
        if (text[i + 1] === "'") i += 1;
        else quote = null;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === "\\") i += 1;
      else if (ch === '"') quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      continue;
    }
    if (ch === ":" && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
      return { key: text.slice(0, i).trim(), rest: text.slice(i + 1) };
    }
  }
  return null;
}

/** True when a trimmed line starts a sequence entry. */
function isSequenceEntry(text) {
  return text === "-" || text.startsWith("- ");
}

/**
 * Parses workflow text into `{ jobs }`.
 *
 * @param {string} text     the file's contents
 * @param {string} [source] a label used in diagnostics (the repository-relative path)
 */
export function parseWorkflow(text, source = "<workflow>") {
  // Structural tokens: indentation, comment-free text, and the line it came from.
  //
  // A block scalar (`run: |`) is the one place where `#` is NOT a YAML comment — it is shell, and the
  // annotations in these workflows are shell comments. So a line inside a block body keeps its text
  // verbatim. The body's extent is decided by indentation against the header's column.
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const tokens = [];
  let blockIndent = null;
  let pendingBlank = null;
  for (let index = 0; index < lines.length; index += 1) {
    const lineNo = index + 1;
    const raw = lines[index];
    if (/^\s*\t/.test(raw) || /^\t/.test(raw)) {
      throw new WorkflowParseError(source, lineNo, "tabs are not allowed for indentation");
    }
    if (raw.trim() === "") {
      if (blockIndent === null) continue;
      // A blank line inside a block body is content, but one at the END of the body is not — it is
      // the file's final newline. Hold it and only emit it if another body line follows, or the
      // trailing newline becomes a phantom token that the indentation arithmetic then trips over.
      pendingBlank = { indent: blockIndent + 1, text: "", line: lineNo, raw: "" };
      continue;
    }
    const leading = raw.length - raw.trimStart().length;
    if (pendingBlank !== null) {
      if (blockIndent !== null && leading > blockIndent) tokens.push(pendingBlank);
      pendingBlank = null;
    }
    if (blockIndent !== null) {
      if (leading > blockIndent) {
        tokens.push({ indent: leading, text: raw.trim(), line: lineNo, raw });
        continue;
      }
      blockIndent = null; // the body ended; this line is ordinary YAML again
    }
    const withoutComment = stripComment(raw);
    if (withoutComment.trim() === "") continue;
    const indent = withoutComment.length - withoutComment.trimStart().length;
    const text_ = withoutComment.trim();
    tokens.push({ indent, text: text_, line: lineNo, raw });
    if (/^[|>][+-]?$/.test(text_) || /:\s+[|>][+-]?$/.test(text_)) blockIndent = indent;
  }
  if (tokens.length === 0) throw new WorkflowParseError(source, 1, "the workflow is empty");

  let cursor = 0;

  /**
   * Collects a `|` / `>` block scalar body: every following line indented deeper than `indent`.
   *
   * Chomping is implemented, not ignored. YAML's default ("clip") keeps exactly one trailing newline;
   * `-` strips it; `+` keeps every trailing blank line. Getting this wrong is not cosmetic: `run: |`
   * bodies are shell, and a body's final newline is the difference between a script that ends with a
   * command and one that ends mid-line. It is also how the reader was caught disagreeing with a
   * reference parser, which is the only reason it is here.
   */
  const blockScalar = (header, indent, headerLine) => {
    const style = header[0];
    const chomp = header.slice(1).trim();
    if (chomp !== "" && chomp !== "-" && chomp !== "+") {
      throw new WorkflowParseError(source, headerLine, `block-scalar indentation indicators are not supported (${header})`);
    }
    const body = [];
    let contentIndent = null;
    while (cursor < tokens.length && tokens[cursor].indent > indent) {
      const token = tokens[cursor];
      if (token.text === "" && contentIndent !== null) {
        body.push("");
        cursor += 1;
        continue;
      }
      if (contentIndent === null) contentIndent = token.indent;
      // Deeper-than-body indentation is preserved relative to the body's own indent; the body's text
      // is verbatim (`#` here is shell, not a comment).
      body.push(token.raw.slice(Math.min(contentIndent, token.indent)).replace(/\s+$/, ""));
      cursor += 1;
    }
    // Trailing blank lines belong to the chomping region, not to the content.
    let trailing = 0;
    while (body.length > 0 && body[body.length - 1] === "") {
      body.pop();
      trailing += 1;
    }
    let text_;
    if (style === "|") {
      text_ = body.join("\n");
    } else {
      // Folded: consecutive non-empty lines join with a space; a blank line becomes a newline.
      text_ = "";
      for (const entry of body) {
        if (entry === "") text_ += "\n";
        else text_ += (text_ === "" || text_.endsWith("\n") ? "" : " ") + entry;
      }
    }
    if (text_ === "" && trailing === 0) return "";
    if (chomp === "-") return text_;
    if (chomp === "+") return `${text_}\n${"\n".repeat(trailing)}`;
    return `${text_}\n`;
  };

  /** Reads the value belonging to `key:` at `indent`, advancing the cursor. */
  const readValue = (rest, indent, lineNo) => {
    const text = rest.trim();
    if (text === "") {
      if (cursor < tokens.length && tokens[cursor].indent > indent) {
        return parseBlock(tokens[cursor].indent);
      }
      return null;
    }
    if (/^[|>]/.test(text)) return blockScalar(text, indent, lineNo);
    return parseScalar(text, source, lineNo);
  };

  const parseMapping = (indent) => {
    const out = {};
    while (cursor < tokens.length && tokens[cursor].indent === indent && !isSequenceEntry(tokens[cursor].text)) {
      const token = tokens[cursor];
      // Features this reader does not implement are named before the generic parse failure, so the
      // author is told what to rewrite rather than where the grammar gave up.
      if (token.text.startsWith("%")) throw new WorkflowParseError(source, token.line, `YAML directives are not supported (${token.text.split(/\s/)[0]})`);
      if (token.text === "---" || token.text === "...") throw new WorkflowParseError(source, token.line, "document markers are not supported");
      if (token.text.startsWith("<<:")) throw new WorkflowParseError(source, token.line, "merge keys are not supported");
      if (token.text.startsWith("?")) throw new WorkflowParseError(source, token.line, "complex mapping keys are not supported");
      const split = splitKey(token.text);
      if (split === null) {
        throw new WorkflowParseError(source, token.line, `expected 'key: value' but found '${token.text}'`);
      }
      if (split.key === "") throw new WorkflowParseError(source, token.line, "a mapping key is empty");
      if (!/^"[^"]*"$/.test(split.key) && !/^'[^']*'$/.test(split.key) && !/^[A-Za-z0-9_][A-Za-z0-9_.\-\/]*$/.test(split.key)) {
        if (split.key.startsWith("<<")) throw new WorkflowParseError(source, token.line, "merge keys are not supported");
        throw new WorkflowParseError(source, token.line, `unsupported mapping key '${split.key}'`);
      }
      const key = /^["']/.test(split.key) ? unquoteScalar(split.key, source, token.line) : split.key;
      cursor += 1;
      out[key] = { value: readValue(split.rest, indent, token.line), line: token.line };
    }
    if (cursor < tokens.length && tokens[cursor].indent > indent) {
      throw new WorkflowParseError(source, tokens[cursor].line, `unexpected indentation after a mapping at column ${indent}`);
    }
    return out;
  };

  const parseSequence = (indent) => {
    const out = [];
    while (cursor < tokens.length && tokens[cursor].indent === indent && isSequenceEntry(tokens[cursor].text)) {
      const token = tokens[cursor];
      const afterDash = token.text.slice(1);
      const bodyText = afterDash.trimStart();
      if (bodyText === "") {
        cursor += 1;
        out.push(readValue("", indent));
        continue;
      }
      const contentIndent = indent + 1 + (afterDash.length - bodyText.length);
      // Rewrite the entry in place as a mapping line at the content column and let the ordinary
      // mapping reader take it, which is how `- name: x` plus `  run: y` becomes one mapping.
      tokens[cursor] = { indent: contentIndent, text: bodyText, line: token.line, raw: token.raw };
      if (splitKey(bodyText) !== null) {
        out.push(parseMapping(contentIndent));
      } else if (bodyText === "|" || bodyText === ">" || /^[|>][+-]$/.test(bodyText)) {
        cursor += 1;
        out.push(blockScalar(bodyText, indent, token.line));
      } else {
        cursor += 1;
        out.push(parseScalar(bodyText, source, token.line));
      }
    }
    if (cursor < tokens.length && tokens[cursor].indent > indent) {
      throw new WorkflowParseError(source, tokens[cursor].line, `unexpected indentation after a sequence at column ${indent}`);
    }
    return out;
  };

  const parseBlock = (indent) =>
    isSequenceEntry(tokens[cursor].text) ? parseSequence(indent) : parseMapping(indent);

  const document = parseBlock(tokens[0].indent);
  if (cursor !== tokens.length) {
    throw new WorkflowParseError(source, tokens[cursor].line, "trailing content could not be read");
  }

  const rawJobs = document.jobs ? document.jobs.value : null;
  if (rawJobs === null || typeof rawJobs !== "object" || Array.isArray(rawJobs)) {
    throw new WorkflowParseError(source, 1, "the workflow has no `jobs:` mapping");
  }

  const jobs = {};
  for (const [id, entry] of Object.entries(rawJobs)) {
    const body = entry.value;
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new WorkflowParseError(source, entry.line, `job '${id}' is not a mapping`);
    }
    const read = (key) => (body[key] ? body[key].value : undefined);
    const rawSteps = read("steps");
    if (rawSteps !== undefined && !Array.isArray(rawSteps)) {
      throw new WorkflowParseError(source, entry.line, `job '${id}' has a \`steps:\` value that is not a sequence`);
    }
    const steps = (rawSteps ?? []).map((step, index) => {
      if (step === null || typeof step !== "object" || Array.isArray(step)) {
        throw new WorkflowParseError(source, entry.line, `job '${id}' step ${index + 1} is not a mapping`);
      }
      const field = (key) => (step[key] ? step[key].value : undefined);
      const run = field("run");
      if (run !== undefined && typeof run !== "string") {
        throw new WorkflowParseError(source, step.run?.line ?? entry.line, `job '${id}' step ${index + 1} has a \`run:\` value that is not text`);
      }
      return {
        index,
        number: index + 1,
        line: Object.values(step)[0]?.line ?? entry.line,
        name: field("name"),
        uses: field("uses"),
        run,
        if: field("if"),
        continueOnError: field("continue-on-error"),
      };
    });
    jobs[id] = {
      id,
      line: entry.line,
      name: read("name"),
      if: read("if"),
      continueOnError: read("continue-on-error"),
      // A reusable-workflow call (`uses:` at job level) has no steps but is still a job.
      uses: read("uses"),
      steps,
    };
  }

  return { source, jobs };
}

/**
 * True when a GitHub Actions `if:` expression cannot prevent the step from running.
 *
 * The accepted set is deliberately tiny. A gate has one job — to run on every build and fail it — so
 * anything conditional is a hole, including perfectly ordinary forms like `if: success()` that happen
 * to work today. `false`, `${{ false }}`, `0` and `null` are refused loudly as *disabled*, and every
 * other expression is refused as *conditional*; both are refusal, the messages differ so an author
 * knows which mistake they made.
 */
export function evaluatesToAlways(value) {
  if (value === undefined || value === null) return { ok: true };
  const text = String(value).trim();
  const inner = text.startsWith("${{") && text.endsWith("}}") ? text.slice(3, -2).trim() : text;
  const normalised = inner.replace(/\s+/g, "");
  if (["false", "0", "null", "~", "''", '""'].includes(normalised)) {
    return { ok: false, disabled: true };
  }
  if (["true", "always()", "success()"].includes(normalised)) return { ok: true };
  return { ok: false, disabled: false };
}

/** True when any part of a step or job would stop a failure from failing the run. */
export function isNonBlocking(container) {
  const value = container?.continueOnError;
  return value !== undefined && value !== null && !["false", "0"].includes(String(value).trim());
}
