#!/usr/bin/env node
/**
 * The reader every CI-integrity guard shares: workflow text in, `{ jobs }` out, or a refusal.
 *
 * ## Why this exists
 *
 * `check_test_registration.mjs` used to decide whether CI runs a gate by searching the raw text of
 * `.github/workflows/ci.yml` for `npm run test:callables`. Text is not structure: the string is
 * present in a commented-out step, and inside a step carrying `if: false`, where it never executes —
 * and the guard still reported "CI runs every registered gate". The PR #177 review demonstrated both.
 * A check that cannot tell a command that runs from a command that is written down checks nothing.
 *
 * ## The parser decision (R16-5), with the evidence
 *
 * This was an explicit either/or: keep and harden the hand-written reader, or adopt an established
 * YAML parser and layer validation on it. Both options were built and measured rather than argued.
 *
 * **What the hand-written reader got wrong** (it was correct on everything it claimed to support):
 *
 *   - duplicate keys: accepted, last value wins. Six shapes, including a second top-level `jobs:`
 *     block — a file GitHub refuses to run (`'jobs' is already defined`) read as a valid graph.
 *   - top-level keys it did not model were discarded, so a col-0 trailing mapping vanished silently.
 *   - it refused constructs that are *valid YAML and valid Actions*: anchors, aliases, flow mappings,
 *     block-scalar indentation indicators. A legal anchored workflow was a red build.
 *
 * **What `yaml@2.9.1` gets wrong** (and why a library alone was not the answer either): it has no idea
 * what a GitHub Actions workflow is. It accepts `runs_on`, `runn`, and a step with neither `run` nor
 * `uses` — all of which GitHub rejects. It also accepts `!!python/object` tags without an error (only a
 * warning) and returns the plain value, and it will expand a self-referential alias bomb unless
 * `maxAliasCount` is set.
 *
 * **Conclusion: the two failures are disjoint, so the fix is the union.** YAML *is* a specification
 * with years of edge cases — literal/folded chomping, CRLF, escapes, flow collections, aliases — and a
 * second implementation of it is a standing liability (mine refused legal input on day one). So:
 *
 *   1. `yaml` parses the document. Duplicate keys, multi-document input, tab indentation and alias
 *      expansion attacks are refused by the library, by default, with a line and column.
 *   2. A walk of the parsed document refuses non-standard tags, merge keys and complex keys — the
 *      constructs the library tolerates but Actions does not.
 *   3. A schema allowlist (`TOP_LEVEL_KEYS`, `JOB_KEYS`, `STEP_KEYS`) refuses keys GitHub rejects, so
 *      a typo is a red build instead of an empty `steps:` list that every guard reads as "no gate".
 *
 * Steps 2 and 3 are policy this repository owns and a general YAML library cannot provide, which is
 * why the dependency is a parser and not a validator. It is one package, 1.3 MB, zero transitive
 * dependencies, declared in the root `package.json` and pinned by `package-lock.json`.
 *
 * ## Fail closed
 *
 * Every refusal is a `WorkflowParseError` carrying `source`, `line` and a `reason` naming the
 * construct. There is no partial result: if any check fails, nothing is returned. A guard therefore
 * cannot reason about a workflow the reader only half understood — the class of bug this whole
 * exercise is about.
 *
 * ## Contract preserved from the previous reader
 *
 * `parseWorkflow(text, source)` returns `{ source, jobs }`, where each job carries `id`, `line`,
 * `name`, `if`, `continueOnError`, `uses` and ordered `steps`, and each step carries `index`,
 * `number`, `line`, `name`, `uses`, `run`, `if` and `continueOnError`. Scalars are handled with
 * `schema: "core"`, so `on:` stays the string `"on"` (YAML 1.2) and `if: false` stays the string
 * `"false"` — the guards compare these as text and must keep doing so.
 */
// R16-6 (review F8): only the `documentation` job installs root dependencies. The `supply-chain`,
// `secret-scan` and `functions` jobs run guard scripts without them, so a guard that imports this module
// from one of those jobs would die on a raw `ERR_MODULE_NOT_FOUND` stack trace — correct (it fails
// closed, exit 1) but unactionable: the reader named its own file, not the missing dependency or the
// command that installs it. Fail with the remedy instead.
let YAML;
try {
  ({ default: YAML } = await import("yaml"));
} catch (error) {
  const missing = error?.code === "ERR_MODULE_NOT_FOUND";
  console.error(
    missing
      ? "workflow_structure: the `yaml` package is not installed, so no workflow can be read.\n" +
        "  This guard needs the ROOT dependencies — run `npm ci` at the repository root first.\n" +
        "  (A checkout with only `functions/` installed will not have it: `yaml` is a root dependency.)"
      : `workflow_structure: could not load the \`yaml\` package: ${error?.message ?? error}`,
  );
  process.exit(1);
}

/** Raised for any document that is not a workflow this repository would accept. Never swallowed. */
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
 * The keys accepted at each level. These are Actions vocabulary, not YAML vocabulary, and they are the
 * reason a library is not sufficient on its own.
 *
 * `env:`, `with:` and `permissions:` are deliberately free-form: they are open sets of user-chosen
 * names, so an allowlist there would refuse valid workflows. Everything else is closed.
 */
const TOP_LEVEL_KEYS = new Set([
  "name", "run-name", "on", "permissions", "env", "defaults", "concurrency", "jobs",
]);

const JOB_KEYS = new Set([
  "name", "runs-on", "steps", "needs", "if", "permissions", "environment", "timeout-minutes",
  "defaults", "concurrency", "strategy", "outputs", "env", "uses", "with", "secrets",
  // `jobs.<job_id>.continue-on-error` is real Actions syntax and the guards read it: a job that
  // cannot fail cannot gate anything.
  "continue-on-error",
  // R16-6 (review F2): `container` and `services` are documented job keys and were missing.
  //
  // Their absence was a false POSITIVE of exactly the kind this reader exists to remove: a correct
  // workflow that runs a job inside a Docker image, or alongside a database, was refused with
  // "unknown key". A guard that goes red on valid CI teaches people to weaken the guard.
  "container",
  "services",
]);

/** `jobs.<job_id>.container`: a bare image string, or a mapping with these keys. */
const CONTAINER_KEYS = new Set(["image", "credentials", "env", "ports", "volumes", "options"]);

/**
 * `jobs.<job_id>.services.<service_id>`.
 *
 * Deliberately does NOT include `healthcheck`: that is Docker Compose vocabulary, not Actions. In a
 * service container the health probe is expressed through `options: --health-cmd ...`, which is why
 * `options` is here and `healthcheck` is not. Adding an undocumented key "just in case" would be the
 * same class of error as omitting a documented one.
 */
const SERVICE_KEYS = new Set(["image", "credentials", "env", "ports", "volumes", "options", "command", "entrypoint"]);

const STEP_KEYS = new Set([
  "name", "id", "run", "uses", "with", "if", "env", "working-directory", "continue-on-error",
  "timeout-minutes", "shell",
]);

const FREE_FORM = Symbol("free-form");

/**
 * Scalar text for the fields the guards compare as strings.
 *
 * `schema: "core"` types `true` as a boolean, while the guards and their tests reason in text
 * (`isNonBlocking` accepts both, but a guard that read `continueOnError === "true"` would not). The
 * contract is text, so the boundary converts once, here, instead of every caller remembering.
 */
const asText = (value) => (value === undefined || value === null ? undefined : typeof value === "string" ? value : String(value));

/**
 * The YAML core tags, which Actions resolves. Anything else is refused, not ignored.
 *
 * An earlier version checked only the `tag:yaml.org,2002:` PREFIX, which is useless as a guard:
 * `!!python/object:os.system` is written `tag:yaml.org,2002:python/object:os.system`, so it passes a
 * prefix test while being exactly the tag that must not be honoured. The set is exact for that reason.
 * (`yaml` reports an unresolved tag as a warning and returns the plain value, so relying on it would
 * mean a hostile tag parsed as ordinary text.)
 */
const STANDARD_TAGS = new Set([
  "tag:yaml.org,2002:str", "tag:yaml.org,2002:int", "tag:yaml.org,2002:float", "tag:yaml.org,2002:bool",
  "tag:yaml.org,2002:null", "tag:yaml.org,2002:map", "tag:yaml.org,2002:seq", "tag:yaml.org,2002:timestamp",
  "tag:yaml.org,2002:binary", "tag:yaml.org,2002:merge", "tag:yaml.org,2002:omap", "tag:yaml.org,2002:pairs",
  "tag:yaml.org,2002:set", "tag:yaml.org,2002:value",
]);

/**
 * Walks the parsed nodes for constructs the library tolerates but Actions does not.
 *
 * `yaml` reports an unresolved tag as a *warning* and hands back the plain scalar; for a document
 * being used to decide whether CI gates run, "warn and continue" is the wrong default.
 */
function refuseUnsupportedNodes(node, source, lineCounter, seen) {
  if (node === null || typeof node !== "object") return;
  if (seen.has(node)) return;
  seen.add(node);

  const lineOf = (target) => {
    const position = target?.range?.[0];
    if (position === undefined) return 1;
    return lineCounter.linePos(position).line;
  };

  if (node.tag && !STANDARD_TAGS.has(String(node.tag))) {
    throw new WorkflowParseError(source, lineOf(node), `unsupported YAML tag '${node.tag}' — Actions does not resolve custom tags`);
  }
  if (YAML.isMap(node)) {
    // Duplicate keys are detected here rather than by the library's own `uniqueKeys`, because the
    // library's message ("Map keys must be unique") does not name the key or say where the first one
    // was. This is the defect the PR #178 review raised: a repeated key is a YAML error, and a reader
    // that resolves it last-value-wins reports on a file GitHub refuses to run. Every map is checked,
    // so this holds for the workflow, `jobs:`, a job, `steps:`, a step, and any nested mapping.
    const firstSeen = new Map();
    for (const item of node.items) {
      const key = item.key?.value;
      // R16-6 (review F5): the previous guard was `typeof key === "string"`, so `1:`/`1:` and
      // `true:`/`"true":` duplicates passed — the reference parser rejects them. Keys are compared as
      // their scalar text: YAML resolves `1` and `"1"` to the same mapping key, so they are the same
      // duplicate, and a non-scalar key (`? [a, b]`) is refused separately below as a complex key.
      if (item.key !== undefined && item.key !== null && !YAML.isMap(item.key) && !YAML.isSeq(item.key)) {
        const identity = String(key);
        if (firstSeen.has(identity)) {
          throw new WorkflowParseError(
            source,
            lineOf(item.key),
            `duplicate key '${identity}' (first defined at line ${firstSeen.get(identity)}) — YAML mappings require unique keys, and GitHub Actions rejects the whole workflow when one repeats`,
          );
        }
        firstSeen.set(identity, lineOf(item.key));
      }
    }
    for (const item of node.items) {
      if (item.key && item.key.value === "<<") {
        throw new WorkflowParseError(source, lineOf(item.key), "merge keys (`<<`) are not supported — write the fields out");
      }
      // A complex key is a *collection node* — `? [a, b]` parses as a YAMLSeq whose `.value` is
      // `undefined`, so testing `typeof item.key.value === "object"` never fires. The node kind is the
      // reliable signal, and a non-scalar key is not valid Actions whatever its shape.
      if (item.key && (YAML.isMap(item.key) || YAML.isSeq(item.key))) {
        throw new WorkflowParseError(source, lineOf(item.key), "complex mapping keys are not supported");
      }
      refuseUnsupportedNodes(item.key, source, lineCounter, seen);
      refuseUnsupportedNodes(item.value, source, lineCounter, seen);
    }
    return;
  }
  if (YAML.isSeq(node)) {
    for (const item of node.items) refuseUnsupportedNodes(item, source, lineCounter, seen);
  }
}

/**
 * Parses workflow text into `{ source, jobs }`.
 *
 * @param {string} text     the file's contents
 * @param {string} [source] a label used in diagnostics (the repository-relative path)
 * @throws {WorkflowParseError} on any document that is not a workflow this repository would accept
 */
export function parseWorkflow(text, source = "<workflow>") {
  const lineCounter = new YAML.LineCounter();
  const document = YAML.parseDocument(text, {
    lineCounter,
    schema: "core",
    // Duplicate keys are rejected by `refuseUnsupportedNodes`, which reports the key and both lines.
    // Leaving the library's own check on would surface its vaguer message first.
    uniqueKeys: false,
    // An alias bomb is a resource-exhaustion attack, not a workflow.
    maxAliasCount: 100,
  });

  // The library collects every problem; the first is the one the author needs to see.
  if (document.errors.length > 0) {
    const [first] = document.errors;
    const position = first.linePos?.[0];
    throw new WorkflowParseError(
      source,
      position?.line ?? 1,
      first.message.split("\n")[0].replace(/ at line \d+, column \d+:?$/, ""),
    );
  }

  refuseUnsupportedNodes(document.contents, source, lineCounter, new Set());

  let root;
  try {
    root = document.toJS({ maxAliasCount: 100 });
  } catch (error) {
    // Includes "Excessive alias count", which `toJS` raises rather than `parseDocument`.
    throw new WorkflowParseError(source, 1, String(error.message).split("\n")[0]);
  }

  if (text.trim() === "") throw new WorkflowParseError(source, 1, "the workflow is empty");
  if (root === null || typeof root !== "object" || Array.isArray(root)) {
    throw new WorkflowParseError(source, 1, "the workflow root is not a mapping");
  }
  if (Object.keys(root).length === 0) {
    throw new WorkflowParseError(source, 1, "the workflow is empty");
  }

  const { contents } = document;
  /** The 1-based line a mapping key sits on. */
  const lineOfKey = (mapNode, key) => {
    const pair = mapNode?.items?.find((item) => item.key?.value === key);
    const position = pair?.key?.range?.[0];
    if (position === undefined) return 1;
    return lineCounter.linePos(position).line;
  };

  for (const key of Object.keys(root)) {
    if (!TOP_LEVEL_KEYS.has(key)) {
      throw new WorkflowParseError(
        source,
        lineOfKey(contents, key),
        `unknown top-level key '${key}' — a workflow this reader cannot account for must be refused, not partially read (known: ${[...TOP_LEVEL_KEYS].join(", ")})`,
      );
    }
  }

  const rawJobs = root.jobs;
  if (rawJobs === null || rawJobs === undefined || typeof rawJobs !== "object" || Array.isArray(rawJobs)) {
    throw new WorkflowParseError(source, root.jobs === undefined ? 1 : lineOfKey(contents, "jobs"), "the workflow has no `jobs:` mapping");
  }

  const objectsOf = (value) => (value !== null && typeof value === "object" && !Array.isArray(value) ? Object.entries(value) : []);

  const checkKeys = (mapping, allowed, what, mapNode) => {
    if (allowed === FREE_FORM) return;
    for (const key of Object.keys(mapping ?? {})) {
      if (!allowed.has(key)) {
        throw new WorkflowParseError(
          source,
          lineOfKey(mapNode, key),
          `${what} has unknown key '${key}' — GitHub Actions would reject this workflow; known keys: ${[...allowed].join(", ")}`,
        );
      }
    }
  };

  const jobsNode = contents?.items?.find((item) => item.key?.value === "jobs")?.value;
  const jobNodeFor = (id) => jobsNode?.items?.find((item) => item.key?.value === id)?.value;

  for (const [id, body] of Object.entries(rawJobs)) {
    const jobNode = jobNodeFor(id);
    if (body === null || typeof body !== "object" || Array.isArray(body)) {
      throw new WorkflowParseError(source, lineOfKey(jobsNode, id), `job '${id}' is not a mapping`);
    }
    const jobLine = lineOfKey(jobsNode, id);
    checkKeys(body, JOB_KEYS, `job '${id}'`, jobNode);
    checkKeys(body.env, FREE_FORM, `job '${id}' env`, null);
    checkKeys(typeof body.environment === "string" ? {} : body.environment, new Set(["name", "url"]), `job '${id}' environment`, null);
    checkKeys(body.concurrency, new Set(["group", "cancel-in-progress"]), `job '${id}' concurrency`, null);

    // --- `container:` ---------------------------------------------------------------------------
    // A bare string (`container: node:18`) is the documented short form and carries no keys to check.
    // The mapping form is validated against CONTAINER_KEYS; `credentials` is an open {username,
    // password} map, and `env`/`ports`/`volumes`/`options` are free-form values.
    const container = body.container;
    if (container !== undefined && container !== null && typeof container !== "string") {
      if (typeof container !== "object" || Array.isArray(container)) {
        throw new WorkflowParseError(source, lineOfKey(jobNode, "container") ?? jobLine, `job '${id}' has a \`container:\` value that is neither an image name nor a mapping`);
      }
      checkKeys(container, CONTAINER_KEYS, `job '${id}' container`, null);
      checkKeys(container.credentials, new Set(["username", "password"]), `job '${id}' container credentials`, null);
      checkKeys(container.env, FREE_FORM, `job '${id}' container env`, null);
    }

    // --- `services:` ----------------------------------------------------------------------------
    // A mapping of service id -> definition. Each definition is a mapping with SERVICE_KEYS; `image`
    // is the only required field, and a service without one can never start.
    const services = body.services;
    if (services !== undefined && services !== null) {
      if (typeof services !== "object" || Array.isArray(services)) {
        throw new WorkflowParseError(source, lineOfKey(jobNode, "services") ?? jobLine, `job '${id}' has a \`services:\` value that is not a mapping of service definitions`);
      }
      for (const [serviceId, definition] of Object.entries(services)) {
        if (definition === null || typeof definition !== "object" || Array.isArray(definition)) {
          throw new WorkflowParseError(source, lineOfKey(jobNode, "services") ?? jobLine, `job '${id}' service '${serviceId}' is not a mapping`);
        }
        checkKeys(definition, SERVICE_KEYS, `job '${id}' service '${serviceId}'`, null);
        checkKeys(definition.credentials, new Set(["username", "password"]), `job '${id}' service '${serviceId}' credentials`, null);
        checkKeys(definition.env, FREE_FORM, `job '${id}' service '${serviceId}' env`, null);
        if (definition.image === undefined || definition.image === null) {
          throw new WorkflowParseError(source, lineOfKey(jobNode, "services") ?? jobLine, `job '${id}' service '${serviceId}' has no \`image:\` — a service container cannot start without one`);
        }
      }
    }

    if (body.steps !== undefined) {
      if (!Array.isArray(body.steps)) {
        throw new WorkflowParseError(source, lineOfKey(jobNode, "steps") ?? lineOfKey(jobsNode, id), `job '${id}' has a \`steps:\` value that is not a sequence`);
      }
      body.steps.forEach((step, index) => {
        if (step === null || typeof step !== "object" || Array.isArray(step)) {
          throw new WorkflowParseError(source, lineOfKey(jobNode, "steps") ?? 1, `job '${id}' step ${index + 1} is not a mapping`);
        }
        checkKeys(step, STEP_KEYS, `job '${id}' step ${index + 1}`, null);
      });
    }

    // --- Semantic checks (R16-6, review F3) ----------------------------------------------------
    //
    // A valid YAML document is not necessarily a valid workflow. These four shapes are rejected by
    // GitHub Actions and were previously accepted here — false negatives, so an invalid workflow read
    // as valid. They are checked in the reader (one place) rather than in each guard.
    //
    // The bounds matter: `check_workflow_structure` already catches a dead step and a job with no
    // work at all, but neither it nor anything else caught a missing `runs-on`, a step carrying both
    // `uses:` and `run:`, or a reusable-workflow call that also declares `runs-on`/`steps`. None of
    // these can hide a gate — `run:` survives in every case — which is why they are MEDIUM and not
    // gate-bypass material.
    const isReusableCall = body.uses !== undefined && body.uses !== null;

    if (isReusableCall) {
      // A reusable-workflow call runs no steps of its own; `runs-on` is not allowed alongside `uses`.
      if (body["runs-on"] !== undefined) {
        throw new WorkflowParseError(source, jobLine, `job '${id}' is a reusable-workflow call (\`uses:\`) and cannot also set \`runs-on:\``);
      }
      if (body.steps !== undefined) {
        throw new WorkflowParseError(source, jobLine, `job '${id}' is a reusable-workflow call (\`uses:\`) and cannot also define \`steps:\``);
      }
    } else if (body["runs-on"] === undefined || body["runs-on"] === null) {
      // Everything that is not a reusable call must say where it runs.
      throw new WorkflowParseError(source, jobLine, `job '${id}' has no \`runs-on:\` — a job that is not a reusable-workflow call must declare a runner`);
    }

    if (Array.isArray(body.steps)) {
      body.steps.forEach((step, index) => {
        const hasRun = step.run !== undefined && step.run !== null;
        const hasUses = step.uses !== undefined && step.uses !== null;
        if (!hasRun && !hasUses) {
          throw new WorkflowParseError(source, lineOfKey(jobNode, "steps") ?? jobLine, `job '${id}' step ${index + 1} has neither \`run:\` nor \`uses:\` — it can never do anything`);
        }
        if (hasRun && hasUses) {
          throw new WorkflowParseError(source, lineOfKey(jobNode, "steps") ?? jobLine, `job '${id}' step ${index + 1} has both \`uses:\` and \`run:\` — GitHub Actions runs exactly one of them, so this step means one of two different things`);
        }
      });
    }
  }
  checkKeys(root.concurrency, new Set(["group", "cancel-in-progress"]), "workflow concurrency", contents);
  checkKeys(root.defaults, new Set(["run"]), "workflow defaults", contents);

  // Build the contract the guards consume. `steps` keeps document order, which is the order CI runs
  // them in; `line` is the line the step begins on, used in every diagnostic.
  const stepsNodeFor = (jobNode) => jobNode?.items?.find((item) => item.key?.value === "steps")?.value;
  const stepNodeLine = (stepNode) => {
    const position = stepNode?.range?.[0];
    if (position === undefined) return 1;
    return lineCounter.linePos(position).line;
  };

  const jobs = {};
  for (const [id, body] of Object.entries(rawJobs)) {
    const jobNode = jobNodeFor(id);
    const stepNodes = stepsNodeFor(jobNode)?.items ?? [];
    const steps = (body.steps ?? []).map((step, index) => {
      if (typeof step.run !== "undefined" && typeof step.run !== "string") {
        throw new WorkflowParseError(source, stepNodeLine(stepNodes[index]), `job '${id}' step ${index + 1} has a \`run:\` value that is not text`);
      }
      return {
        index,
        number: index + 1,
        line: stepNodes[index] ? stepNodeLine(stepNodes[index]) : lineOfKey(jobNode, "steps") ?? 1,
        name: asText(step.name),
        uses: asText(step.uses),
        run: step.run,
        if: asText(step.if),
        continueOnError: asText(step["continue-on-error"]),
      };
    });
    jobs[id] = {
      id,
      line: lineOfKey(jobsNode, id),
      name: asText(body.name),
      if: asText(body.if),
      continueOnError: asText(body["continue-on-error"]),
      // `defaults.run.working-directory`, which decides where a bare `npm run build` executes.
      // `check_guard_wiring` needs it to answer "does this job build functions/lib?" -- `functions`
      // sets it to `functions`, and without it a step that reads compiled output cannot be placed.
      workingDirectory: asText(body.defaults?.run?.["working-directory"]),
      // A reusable-workflow call (`uses:` at job level) has no steps but is still a job.
      uses: asText(body.uses),
      steps,
    };
  }

  // The `on:` triggers, exposed so a guard can ask "would this workflow run on the branch this
  // repository is actually developed on?". Parsed as text, because the guard only needs to compare
  // branch patterns and presence of a trigger kind; it is not trying to evaluate filters.
  const triggers = describeTriggers(contents?.items?.find((item) => item.key?.value === "on")?.value);

  return { source, jobs, triggers };
}

/**
 * Reduce an `on:` node to `{ kinds: string[], pushBranches: string[] }`.
 *
 * Three spellings are accepted, because GitHub accepts three:
 *   on: push                      -> a bare string
 *   on: [push, pull_request]      -> a flow sequence of strings
 *   on:\n  push:\n    branches: [...]  -> a mapping, with an optional branch filter
 *
 * Anything it cannot read yields an empty `kinds`, and the caller reports that rather than assuming.
 */
function describeTriggers(node) {
  const kinds = [];
  const pushBranches = [];
  if (node === undefined || node === null) return { kinds, pushBranches };

  const addKind = (value) => {
    const text = asText(value);
    if (text && !kinds.includes(text)) kinds.push(text);
  };

  if (typeof node === "string") {
    addKind(node);
    return { kinds, pushBranches };
  }

  if (Array.isArray(node)) {
    for (const item of node) addKind(typeof item === "object" && item !== null ? item.value : item);
    return { kinds, pushBranches };
  }

  // A map: each key is a trigger kind.
  const items = node?.items ?? [];
  for (const item of items) {
    const kind = item?.key?.value;
    if (typeof kind !== "string") continue;
    addKind(kind);
    if (kind === "push") {
      const branches = item.value?.items?.find?.((entry) => entry.key?.value === "branches")?.value;
      const list = branches?.items ?? [];
      for (const entry of list) {
        const text = typeof entry === "object" && entry !== null ? entry.value ?? entry.source : entry;
        if (typeof text === "string") pushBranches.push(text);
      }
    }
  }
  return { kinds, pushBranches };
}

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
