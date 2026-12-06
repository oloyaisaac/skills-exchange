/**
 * Shell command parsing, shared by the guards that must distinguish a command that RUNS from text
 * that merely mentions one.
 *
 * ## Why this exists
 *
 * Several guards ask "does the pipeline actually run X?". The first implementations answered it with a
 * regex over the workflow text, and every one of them could be satisfied by printing the command
 * instead of running it:
 *
 *   echo npm run test:callables          # gate never executes
 *   node scripts/x.mjs; echo --flag      # guard runs without its strict flag
 *   echo git merge-base --is-ancestor …  # deploy ancestry gate neutralised
 *
 * That is the same defect in three places: a protection that looks present and does nothing. Command
 * position is a parsing question, so it is parsed here once rather than guessed at per guard.
 *
 * ## What it does not do
 *
 * This is a heuristic for reading the repository's own workflows, not a shell. It splits on the
 * separators that matter for command position and strips the two things that make text look like a
 * command when it is not: a trailing `#` comment, and leading `VAR=value` assignments. It does not
 * understand quoting, subshells, or heredocs. Where that imprecision could matter the resulting check
 * is only ever STRICTER, never more permissive — the failure mode we cannot afford is a guard that
 * passes because it misread the text.
 */

/**
 * Splits shell text into individual commands.
 *
 * Segments are cut on newline, `&&`, `||`, `;`, `|`, and after `then`/`do`/`else`. Newline matters
 * most: a `run: |` block is one command per line, and leaving it out makes an entire job parse as a
 * single segment.
 *
 * @param {string} text
 * @returns {string[]} trimmed command strings, comments and env assignments removed
 */
export function commandsIn(text) {
  return text
    .split(/&&|\|\||[;|]|\bthen\b|\bdo\b|\belse\b|\n/)
    .map((segment) =>
      segment
        // A trailing shell comment is not part of the command. `node x.mjs # --flag` must not read as
        // running the guard with that flag. (A quoted `#` inside an argument is rare in this repo's
        // workflows, and treating it as a comment only makes a check stricter.)
        .replace(/(^|\s)#.*$/, "")
        .trim()
        // Leading environment assignments (`NODE_OPTIONS=x`) are not the command word.
        .replace(/^(?:[A-Za-z_][\w]*=[^\s]*\s+)*/, "")
        // Shell keywords that precede the command word: `if ! git …`, `while ! x`, `until x`.
        // Without this the command is seen as starting with `if`, and a real gate looks absent.
        .replace(/^(?:if|elif|while|until|!)\s+/g, "")
        .replace(/^!\s+/, "")
        .trim(),
    )
    .filter(Boolean);
}

/**
 * True when one command runs `node` with the given script as an argument.
 *
 * @param {string} text
 * @param {string} scriptName basename, e.g. `check_ci_integrity.mjs`
 */
export function runsScript(text, scriptName) {
  return commandsIn(text).some((cmd) => /^node\s/.test(cmd) && cmd.includes(scriptName));
}

/**
 * True when one command runs `node <script>` AND carries `flag` as an argument of that same command.
 *
 * The flag must belong to the command that runs the guard: `node x.mjs; echo --flag` runs the guard
 * without it.
 *
 * @param {string} text
 * @param {string} scriptName
 * @param {string} flag e.g. `--require-differential`
 */
export function runsWithFlag(text, scriptName, flag) {
  return commandsIn(text).some(
    (cmd) =>
      /^node\s/.test(cmd) &&
      cmd.includes(scriptName) &&
      cmd.split(/\s+/).includes(flag),
  );
}

/**
 * True when one command actually INVOKES `program` with every one of `requiredArgs`.
 *
 * Used for shell tools rather than node scripts: the deploy ancestry gate is `git merge-base
 * --is-ancestor`, and `echo git merge-base --is-ancestor` must not satisfy it.
 *
 * @param {string} text
 * @param {string} program e.g. `git`
 * @param {string[]} requiredArgs all must appear as arguments of the same command
 */
export function runsCommand(text, program, requiredArgs) {
  return commandsIn(text).some((cmd) => {
    const words = cmd.split(/\s+/);
    if (words[0] !== program) return false;
    return requiredArgs.every((arg) => words.includes(arg));
  });
}
