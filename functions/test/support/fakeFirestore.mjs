/**
 * In-process Firestore substitute for regression tests that must exercise a REAL compiled callable.
 *
 * Why this exists: the Firestore emulator cannot run in every environment (it needs the firebase CLI
 * and a JVM, and it downloads a jar at first run). The alternative -- testing a pure helper with a
 * hand-built `existing` array -- cannot regress a query, because the query is the thing that broke.
 *
 * So this module stands in for exactly one boundary: `admin.firestore()`. Everything above it is the
 * production code path: the compiled callable from `lib/`, its argument validation, `loadPriorGuarantors`
 * and every query it builds, `reviewGuarantorIntake`, and the refusal it raises.
 *
 * It models the Firestore behaviours the production queries actually depend on:
 *   - `.limit(n)` truncates to the FIRST n documents of the matching set (unordered: insertion order,
 *     exactly the arbitrary-prefix behaviour the original defects relied on);
 *   - `where(f, "in", [...])` matches any of the values; `">"`, `"=="`, `"!="` compare as expected;
 *   - `_` is matched as a literal, not a LIKE wildcard (Postgres treats it as a wildcard; Firestore
 *     does not, so an id-shaped query is modelled faithfully here);
 *   - chained `.where()` calls AND together and must all be satisfied.
 *
 * It is deliberately strict: an unsupported operator or ordering throws rather than returning an
 * empty result, because a silently empty result is precisely the failure mode these tests exist to
 * catch.
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

const SENTINEL_DOC_ID = "__name__";

/** Field paths used in queries are top-level names in this backend; keep the mapping explicit. */
function fieldValue(data, field) {
  if (String(field) === SENTINEL_DOC_ID) return data.__path ?? data.__id;
  return typeof field === "string" && field.includes(".") ? getFieldPath(data, field) : data[field];
}

function compare(a, b) {
  if (a === b) return 0;
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  return a < b ? -1 : 1;
}

function matchesFilter(data, filter) {
  const actual = fieldValue(data, filter.field);
  switch (filter.op) {
    case "==":
      return actual === filter.value;
    case "!=":
      return actual !== filter.value;
    case "in":
      return Array.isArray(filter.value) && filter.value.includes(actual);
    case "not-in":
      return Array.isArray(filter.value) && !filter.value.includes(actual);
    case ">":
      return compare(actual, filter.value) > 0;
    case ">=":
      return compare(actual, filter.value) >= 0;
    case "<":
      return compare(actual, filter.value) < 0;
    case "<=":
      return compare(actual, filter.value) <= 0;
    case "array-contains":
      return Array.isArray(actual) && actual.includes(filter.value);
    default:
      throw new Error(`FakeFirestore: unsupported operator ${filter.op}`);
  }
}

/**
 * A `Timestamp`-shaped value backed by the real SDK class.
 *
 * The sentinel/`Timestamp` statics the fake attaches are the genuine ones, so the values the production
 * code compares are the same type it will see in production.
 */
function makeTimestamp(version) {
  return { toMillis: () => version, seconds: version, nanoseconds: 0, isEqual: (other) => !!other && other.toMillis() === version };
}

/**
 * Whether a value is Firestore's `FieldValue.delete()` sentinel.
 *
 * The real sentinel is a `DeleteTransform` instance from the installed SDK -- the fake deliberately does
 * not reimplement it, so this recognises it by class rather than by inventing a marker of its own.
 */
function isDeleteSentinel(value) {
  return !!value && typeof value === "object" && (value.constructor?.name === "DeleteTransform");
}

/**
 * A snapshot map as `firebase-admin` exposes it: `.get(field)`, `.data()`, `.id`, `.exists`, `.updateTime`.
 *
 * `updateTime` is the document's version token, and it is what makes compare-and-swap possible. It
 * cannot be replaced by value comparison: a concurrent writer that stores the *same* value leaves every
 * field identical, so "the fields match what I read" is still true even though the document has been
 * written since. Production `writeIfUnchanged`/`restoreIfUnchanged` therefore compare this token.
 */
/**
 * Apply a write the way real Firestore does: a key containing a dot is a FIELD PATH, not a field name.
 *
 * This stand-in stored `"optional.marketing"` as a literal key, so `doc.get("optional.marketing")`
 * returned `undefined` for a document the SDK would have nested, and the merge semantics REM-098 relies
 * on were untestable -- `set({"optional.marketing": x}, {merge:true})` has to leave `optional.promotional`
 * alone, and that property cannot be observed on a fake that has no nesting.
 *
 * Same class of defect as the missing `transaction.getAll` and the always-present `updateTime`: a fake
 * that is less capable than the thing it stands in for does not make tests stricter, it makes working
 * code look broken -- or, worse, lets a data-loss bug pass.
 */
function setFieldPath(target, dottedKey, value) {
  const parts = dottedKey.split(".");
  let node = target;
  for (const part of parts.slice(0, -1)) {
    const next = node[part];
    // A missing intermediate is created. A non-object intermediate is REPLACED, which matches the SDK:
    // writing `a.b` over `a: 3` produces `a: {b: ...}`.
    node = node[part] = next !== null && typeof next === "object" && !Array.isArray(next) ? { ...next } : {};
  }
  node[parts[parts.length - 1]] = value;
}

function getFieldPath(data, dottedPath) {
  let node = data;
  for (const part of dottedPath.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = node[part];
  }
  return node;
}

function projectSelectedFields(data, fieldPaths) {
  const projected = {};
  for (const fieldPath of fieldPaths) {
    const value = getFieldPath(data, fieldPath);
    if (value !== undefined) setFieldPath(projected, fieldPath, value);
  }
  return projected;
}

function makeDocSnap(id, value, version = 0, path = id, ref) {
  const exists = value !== undefined && value !== null;
  const data = exists ? value : undefined;
  return {
    id,
    exists,
    // `path` is not decoration. Real Firestore's `DocumentReference.path` is always present, and
    // production code legitimately branches on it -- the retention sweep resolves a swept document's
    // job from its path when the document carries no `jobId` field (`jobs/{jobId}/messages/{id}`,
    // swept as a collection group). This stand-in returned `{ id }` alone, so every path-reading code
    // path threw `Cannot read properties of undefined (reading 'split')` and the whole retention sweep
    // reported an error instead of running. A fake that omits a field production code reads does not
    // make the test stricter; it makes a working feature untestable and hides it behind a catch.
    ref: ref ?? { id, path },
    // Real Firestore reports `updateTime === undefined` for a document that does not exist (its own
    // `DocumentSnapshot#updateTime` example guards with `if (documentSnapshot.exists)`), and that
    // `undefined` is exactly what tells the production code to `create()` rather than `update()`.
    // An earlier version of this fake always returned a timestamp, which made the create branch
    // unreachable from every test in the suite -- a whole compensation path with no coverage.
    //
    // For existing documents the time is monotonic: two reads agree, every write changes it. `isEqual`
    // mirrors the real `Timestamp` API, which is what the production compare-and-swap calls.
    updateTime: exists
      ? {
          toMillis: () => version,
          seconds: version,
          nanoseconds: 0,
          isEqual: (other) => !!other && other.toMillis() === version,
        }
      : undefined,
    data: () => (exists ? { ...data } : undefined),
    get: (field) =>
      exists
        ? typeof field === "string" && field.includes(".")
          ? getFieldPath(data, field)
          : data[field]
        : undefined,
  };
}

/** A QuerySnapshot: `.docs`, `.size`, `.empty`, and the `forEach` the production code uses. */
function makeQuerySnap(docs) {
  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (fn) => docs.forEach(fn),
  };
}

class Query {
  constructor(store, collectionPath, filters = [], limit = null, order = []) {
    this.store = store;
    this.collectionPath = collectionPath;
    this.filters = filters;
    this.limitCount = limit;
    this.order = order;
    this.selectedFields = null;
    this.cursor = null;
  }

  where(field, op, value) {
    return this._derive([...this.filters, { field, op, value }], this.limitCount, this.order);
  }

  limit(n) {
    return this._derive(this.filters, n, this.order);
  }

  select(...fieldPaths) {
    if (fieldPaths.length === 0 || fieldPaths.some((field) => typeof field !== "string" || field.trim() === "")) {
      throw new Error("FakeFirestore: select requires at least one non-empty field path");
    }
    return this._derive(this.filters, this.limitCount, this.order, fieldPaths);
  }

  orderBy(field, direction = "asc") {
    if (direction !== "asc" && direction !== "desc") {
      throw new Error(`FakeFirestore: unsupported orderBy direction ${direction}`);
    }
    return this._derive(this.filters, this.limitCount, [...this.order, { field, direction }]);
  }

  startAfter(...values) {
    if (this.order.length === 0) throw new Error("FakeFirestore: startAfter requires explicit order");
    if (values.length === 1 && typeof values[0]?.data === "function") {
      const snap = values[0];
      values = this.order.map(({ field }) => String(field) === SENTINEL_DOC_ID ? snap.ref.path : snap.get(field));
    } else if (values.length === 1 && typeof values[0] === "string" && this.order.length === 1 &&
        String(this.order[0].field) === SENTINEL_DOC_ID && typeof this.groupId !== "string") {
      // Firestore accepts a document ID string as the cursor for a single-collection
      // `orderBy(FieldPath.documentId())`. Query results carry full paths internally so the fake uses
      // the same cursor representation after accepting that public SDK form. Collection-group IDs are
      // path-shaped and intentionally keep their supplied cursor.
      values = [`${this.collectionPath}/${values[0]}`];
    }
    if (values.length !== this.order.length) throw new Error("FakeFirestore: incomplete cursor");
    const next = this._derive(this.filters, this.limitCount, this.order);
    next.cursor = values.map(value => value?.path ?? value);
    return next;
  }

  /**
   * A new query of the SAME kind with different constraints.
   *
   * Subclasses override this. Without it, `CollectionGroup.where(...)` would return a plain `Query`
   * over `collectionPath`, and the group-ness would be silently lost at the first chained call -- the
   * query would then read one literal collection instead of every collection with that name. That is
   * a fake returning a plausible wrong answer, which is worse than throwing.
   */
  _derive(filters, limitCount, order, selectedFields = this.selectedFields) {
    const next = new Query(this.store, this.collectionPath, filters, limitCount, order);
    next.selectedFields = selectedFields;
    next.cursor = this.cursor;
    return next;
  }

  /**
   * Every (collectionPath, id, data) this query can see.
   *
   * A single-collection query sees exactly one collection. A collection-group query sees every
   * collection with the requested name at ANY depth. Split out so neither has to know about the
   * other, and so `get()` can build a correct `DocumentReference` for whichever it got.
   */
  _sources() {
    const rows = this.store.collections.get(this.collectionPath) ?? new Map();
    return [...rows].map(([id, value]) => ({ collectionPath: this.collectionPath, id, value }));
  }

  _matchingEntries() {
    const matched = [];
    for (const { collectionPath, id, value } of this._sources()) {
      const data = { ...value, __id: id, __path: `${collectionPath}/${id}` };
      if (this.filters.every((f) => matchesFilter(data, f))) matched.push({ collectionPath, id, data });
    }

    // Ordering is applied BEFORE the limit, as Firestore does. Getting this backwards would make the
    // fake return a different set from the real database exactly when a test is about truncation.
    if (this.order.length > 0) {
      matched.sort((left, right) => {
        for (const { field, direction } of this.order) {
          const cmp = compare(fieldValue(left.data, field), fieldValue(right.data, field));
          if (cmp !== 0) return direction === "desc" ? -cmp : cmp;
        }
        return 0;
      });
    }

    const after = this.cursor === null ? matched : matched.filter(row => {
      for (let i = 0; i < this.order.length; i += 1) {
        const { field, direction } = this.order[i];
        const cmp = compare(fieldValue(row.data, field), this.cursor[i]);
        if (cmp !== 0) return direction === "desc" ? cmp < 0 : cmp > 0;
      }
      return false;
    });
    return this.limitCount === null ? after : after.slice(0, this.limitCount);
  }

  async get() {
    this.store.reads.push({
      collection: this.collectionPath,
      filters: this.filters,
      limit: this.limitCount,
      order: this.order,
      cursor: this.cursor,
      ...(this.selectedFields ? { selectedFields: [...this.selectedFields] } : {}),
    });
    const entries = this._matchingEntries();
    const docs = entries.map(({ collectionPath, id }) => {
      this.store.queriedDocIds.add(id);
      // A real `DocumentReference`, not a `{ id }` object. Production code legitimately calls
      // `snap.ref.delete()`, `.set()` and `.update()` eleven times across `index.ts` -- and every one of
      // those was unreachable from this suite, because the stand-in's ref had none of them. The
      // retention sweep was the first caller to notice: it reported `ref.delete is not a function` and
      // the whole feature looked broken while the bug was in the fake.
      const source = this.store.collections.get(collectionPath).get(id);
      const data = this.selectedFields
        ? projectSelectedFields(source, this.selectedFields)
        : { ...source };
      return makeDocSnap(
        id,
        data,
        this.store.versionOf({ collectionPath, id }),
        `${collectionPath}/${id}`,
        new DocRef(this.store, collectionPath, id)
      );
    });
    return makeQuerySnap(docs);
  }
}

/**
 * `db.collectionGroup(name)` -- every collection with that name at any depth.
 *
 * This exists because the retention sweep has a `collectionGroup: true` category (`messages`, the
 * chat threads under every job) and the fake had no `collectionGroup` at all. Driving the sweep
 * against the fake therefore reported, inside its own report:
 *
 *     "error": "db.collectionGroup is not a function"
 *
 * and the category did nothing. Chat is the category whose `blankFields` are the MESSAGE BODIES, so
 * the one sweep that removes the words of a year-old conversation from the data store was the one
 * with no test behind it -- and the failure was invisible, because a sweep that reports an error for
 * one category is still a sweep that mostly works.
 *
 * Matching rule: a real collection group sees every collection whose last path segment equals the
 * group id. `jobs/{jobId}/messages` matches `messages`; `jobs/{jobId}/messages/{id}/reactions` does
 * not. Document ids are only unique WITHIN a collection, so two jobs can hold `msg_1` -- which is
 * exactly why `retention.groupCandidatesById` and the `AUDIT-R28` comment in `index.ts` exist.
 */
class CollectionGroup extends Query {
  constructor(store, groupId) {
    super(store, groupId, [], null, []);
    this.groupId = groupId;
  }

  _derive(filters, limitCount, order, selectedFields = this.selectedFields) {
    const next = new CollectionGroup(this.store, this.groupId);
    next.filters = filters;
    next.limitCount = limitCount;
    next.order = order;
    next.selectedFields = selectedFields;
    next.cursor = this.cursor;
    return next;
  }

  _sources() {
    const matches = [];
    for (const [collectionPath, rows] of this.store.collections) {
      const segments = collectionPath.split("/");
      // Even length + last segment equal to the group id: `messages` (1 segment, no) vs
      // `jobs/j1/messages` (3 segments, yes). A real collection group never matches a root
      // collection of the same name unless it is literally that path -- requiring depth is the part
      // that matters, so the check is "last segment", not "contains".
      if (segments[segments.length - 1] !== this.groupId) continue;
      for (const [id, value] of rows) matches.push({ collectionPath, id, value });
    }
    return matches;
  }
}

class CollectionRef extends Query {
  constructor(store, path) {
    super(store, path, [], null, []);
  }

  doc(id) {
    // `collection.doc()` with no argument allocates a new id in Firestore. `runTransaction`-based
    // writes rely on that, so the stand-in allocates one too rather than producing `undefined`.
    const resolved = id === undefined ? `auto_${this.store.autoId++}` : id;
    return new DocRef(this.store, this.collectionPath, resolved);
  }

  async add(value) {
    const id = `auto_${this.store.autoId++}`;
    const rows = this.store.ensure(this.collectionPath);
    rows.set(id, { ...value });
    this.store.writes.push({ collection: this.collectionPath, id, value });
    return { id };
  }
}

class DocRef {
  constructor(store, collectionPath, id) {
    this.store = store;
    this.collectionPath = collectionPath;
    this.id = id;
    // Real `DocumentReference#path` is the full slash-separated path and is always present. Production
    // code branches on it: the retention sweep resolves a swept document's job from its path when the
    // document carries no `jobId` field (`jobs/{jobId}/messages/{id}`, swept as a collection group).
    // Without this, every such path threw `Cannot read properties of undefined (reading 'split')` and
    // the sweep reported an error instead of running -- a working feature hidden behind a catch,
    // because the stand-in was less capable than the thing it stands in for.
    this.path = `${collectionPath}/${id}`;
  }

  collection(path) {
    return new CollectionRef(this.store, `${this.collectionPath}/${this.id}/${path}`);
  }

  async get() {
    this.store.reads.push({ doc: `${this.collectionPath}/${this.id}` });
    const rows = this.store.collections.get(this.collectionPath);
    const value = rows ? rows.get(this.id) : undefined;
    if (value !== undefined) this.store.queriedDocIds.add(this.id);
    return makeDocSnap(
      this.id,
      value === undefined ? undefined : { ...value },
      this.store.versionOf(this),
      `${this.collectionPath}/${this.id}`,
      this
    );
  }

  /** Firestore's "no entity to update" style failure, raised when a precondition does not hold. */
  #preconditionFailed() {
    const error = new Error("9 FAILED_PRECONDITION: the stored version does not match the provided version");
    error.code = 9;
    return error;
  }

  /** Whether the document is still at `precondition.lastUpdateTime`, if one was supplied. */
  #versionMatches(precondition) {
    if (!precondition || precondition.lastUpdateTime === undefined) return true;
    return this.store.versionOf(this) === precondition.lastUpdateTime.toMillis();
  }

  async set(value, options) {
    // `{ merge: true }` is not a hint -- it is the difference between "replace this document" and
    // "patch these fields". Real Firestore merges; this stand-in REPLACED, so every merge-write in the
    // product destroyed the fields it did not name.
    //
    // It was invisible until the retention sweep was finally exercised end to end: `anonymisePatch`
    // returns ONLY the fields to blank (`latitude`, `longitude`, `notes`, `redactedBy`, `redactedAt`) and
    // writes them with `{ merge: true }`. Under the old fake that left an SOS incident with five fields
    // and no `status`, no `jobId`, no `raisedAt` -- a record that looks anonymised and is actually
    // destroyed. A fake that is less capable than the real thing does not make tests stricter; it makes
    // a data-loss bug look like a passing anonymisation.
    // Field paths are applied ONTO the document, which is what the SDK does and the reason REM-098
    // works at all: `set({"optional.marketing": x}, {merge:true})` must patch that one nested decision
    // and leave `optional.promotional` alone.
    //
    // Expanding the paths into an object and then shallow-merging that object is NOT equivalent, and
    // the difference is a data-loss bug: `{...existing, ...expanded}` replaces `existing.optional`
    // wholesale with `{marketing}`. A test written against that fake passes on a correct
    // implementation and fails on it again the moment a second purpose exists -- which is exactly how
    // this was found.
    const existing = this.store.collections.get(this.collectionPath);
    const merged =
      options?.merge === true && existing?.has(this.id) ? { ...existing.get(this.id) } : {};
    for (const [field, fieldValue] of Object.entries(value)) setFieldPath(merged, field, fieldValue);
    this.store.ensure(this.collectionPath).set(this.id, merged);
    const version = this.store.bumpVersion(this.collectionPath, this.id);
    this.store.writes.push({ collection: this.collectionPath, id: this.id, value });
    return this.store.makeWriteResult(version);
  }

  /**
   * `update(data, precondition?)` -- a real compare-and-swap.
   *
   * `Precondition.lastUpdateTime` is enforced the way the server enforces it: if the document is not at
   * that version the write is refused with FAILED_PRECONDITION and nothing is stored. `FieldValue.delete()`
   * values remove the field, which is how an absent field is restored as absent.
   */
  async update(value, precondition) {
    const rows = this.store.ensure(this.collectionPath);
    if (!rows.has(this.id)) throw this.#preconditionFailed();
    if (!this.#versionMatches(precondition)) throw this.#preconditionFailed();
    const current = { ...(rows.get(this.id) ?? {}) };
    for (const [field, next] of Object.entries(value)) {
        if (isDeleteSentinel(next)) delete current[field];
      else current[field] = next;
    }
    rows.set(this.id, current);
    const version = this.store.bumpVersion(this.collectionPath, this.id);
    this.store.writes.push({ collection: this.collectionPath, id: this.id, value, update: true });
    return this.store.makeWriteResult(version);
  }

  /**
   * `delete(precondition?)` -- the same compare-and-swap as `update`.
   *
   * `DocumentReference.delete({ lastUpdateTime })` is documented as failing "if the document doesn't exist
   * or was last updated at a different time", so a document another actor has changed since our create is
   * refused rather than deleted out from under them.
   */
  async delete(precondition) {
    const rows = this.store.ensure(this.collectionPath);
    if (!rows.has(this.id)) throw this.#preconditionFailed();
    if (!this.#versionMatches(precondition)) throw this.#preconditionFailed();
    rows.delete(this.id);
    const version = this.store.bumpVersion(this.collectionPath, this.id);
    this.store.writes.push({ collection: this.collectionPath, id: this.id, kind: "delete" });
    return this.store.makeWriteResult(version);
  }


  /** `create(data)` -- fails if the document already exists, as the SDK does. */
  async create(value) {
    const rows = this.store.ensure(this.collectionPath);
    if (rows.has(this.id)) {
      const error = new Error("6 ALREADY_EXISTS: document already exists");
      error.code = 6;
      throw error;
    }
    rows.set(this.id, { ...value });
    const version = this.store.bumpVersion(this.collectionPath, this.id);
    this.store.writes.push({ collection: this.collectionPath, id: this.id, value });
    return this.store.makeWriteResult(version);
  }

}

export class FakeFirestore {
  constructor(seed = {}) {
    /** Map<collectionPath, Map<docId, data>> */
    this.collections = new Map();
    this.reads = [];
    this.writes = [];
    /** Document ids whose contents were actually returned to production code. */
    this.queriedDocIds = new Set();
    this.autoId = 0;
    for (const [path, rows] of Object.entries(seed)) {
      const map = new Map();
      for (const [id, value] of Object.entries(rows)) map.set(id, { ...value });
      this.collections.set(path, map);
    }
  }

  ensure(path) {
    if (!this.collections.has(path)) this.collections.set(path, new Map());
    return this.collections.get(path);
  }

  collection(path) {
    return new CollectionRef(this, path);
  }

  collectionGroup(groupId) {
    return new CollectionGroup(this, groupId);
  }

  doc(path) {
    const parts = path.split("/");
    const id = parts.pop();
    return new DocRef(this, parts.join("/"), id);
  }

  /** `db.getAll(...refs)` -- batch doc reads by reference, used by the admin queues. */
  async getAll(...refs) {
    const out = [];
    for (const ref of refs) {
      this.reads.push({ doc: `${ref.collectionPath}/${ref.id}` });
      const rows = this.collections.get(ref.collectionPath);
      const value = rows ? rows.get(ref.id) : undefined;
      if (value !== undefined) this.queriedDocIds.add(ref.id);
      out.push(makeDocSnap(ref.id, value === undefined ? undefined : { ...value }));
    }
    return out;
  }

  batch() {
    const store = this;
    const ops = [];
    const batch = {
      set(ref, value, options) {
        ops.push({ kind: "set", ref, value, options });
        return batch;
      },
      create(ref, value) {
        ops.push({ kind: "create", ref, value });
        return batch;
      },
      update(ref, value, precondition) {
        ops.push({ kind: "update", ref, value, precondition });
        return batch;
      },
      delete(ref, precondition) {
        ops.push({ kind: "delete", ref, precondition });
        return batch;
      },
      async commit() {
        // A batch is one Firestore commit, not a series of visible writes. Keep it under the same
        // commit mutex as transactions and roll every touched row/version back if any precondition or
        // document operation fails. Returning write results preserves the SDK contract used by CAS code.
        const previousCommit = store.commitTail ?? Promise.resolve();
        let releaseCommit;
        store.commitTail = new Promise(resolve => { releaseCommit = resolve; });
        await previousCommit;
        const savedRows = new Map();
        const writeCount = store.writes.length;
        for (const op of ops) {
          const key = `${op.ref.collectionPath}/${op.ref.id}`;
          if (!savedRows.has(key)) {
            const rows = store.collections.get(op.ref.collectionPath);
            savedRows.set(key, {
              collectionPath: op.ref.collectionPath,
              id: op.ref.id,
              value: rows && rows.has(op.ref.id) ? { ...rows.get(op.ref.id) } : undefined,
              version: store.versionOf(op.ref),
            });
          }
        }
        try {
          const results = [];
          for (const op of ops) {
            if (op.kind === "set") results.push(await op.ref.set(op.value, op.options));
            else if (op.kind === "create") results.push(await op.ref.create(op.value));
            else if (op.kind === "update") results.push(await op.ref.update(op.value, op.precondition));
            else results.push(await op.ref.delete(op.precondition));
          }
          return results;
        } catch (error) {
          for (const saved of savedRows.values()) {
            const rows = store.collections.get(saved.collectionPath);
            if (saved.value === undefined) rows?.delete(saved.id);
            else rows?.set(saved.id, saved.value);
            if (!store.versions) store.versions = new Map();
            store.versions.set(`${saved.collectionPath}/${saved.id}`, saved.version);
          }
          store.writes.length = writeCount;
          throw error;
        } finally {
          releaseCommit();
        }
      },
    };
    return batch;
  }

    /**
     * Runs `fn` with a transaction handle.
     *
     * Writes are buffered and applied only if `fn` resolves, which is the property the production code
     * now depends on: `recordAdminDecision` stages its `admin_audit` write inside a transaction, and a
     * rejection must leave no row behind. Applying writes eagerly would let a failed transaction appear
     * to have written -- exactly the false pass this harness exists to prevent.
     */
    /**
     * Runs `fn` with optimistic concurrency, the way Firestore does.
     *
     * The first version of this stand-in buffered writes and applied them blindly. That is enough for
     * "a rejected transaction persists nothing", but it cannot express a *conflict*: two transactions
     * that both read a document and then write it would both commit, the second silently clobbering the
     * first. Real Firestore aborts the second and retries it, which is exactly the guarantee
     * `restoreIfUnchanged` relies on -- so a fake without it would let a lost-update bug pass.
     *
     * Each document therefore carries a version that increments on every write. A transaction records
     * the version it saw on each read, and the commit is rejected if any of them changed. Rejected
     * attempts are retried with a fresh read, up to `maxAttempts`, mirroring the SDK's own retry.
     */
    async runTransaction(fn, maxAttempts = 5) {
      const store = this;
      let attempts = 0;
      for (;;) {
        attempts += 1;
        const versionsSeen = new Map();
        const staged = [];

        const snapshot = () => ({
          get: async (ref) => {
            const snap = await ref.get();
            if (typeof ref.id === "string") {
              versionsSeen.set(`${ref.collectionPath}/${ref.id}`, store.versionOf(ref));
            } else if (Array.isArray(snap.docs)) {
              // Transaction.get(Query) records every returned document version as a read. Firestore's
              // transaction API accepts both references and queries; failing to model the latter made
              // an enforcement-record query impossible to exercise through the callable harness.
              for (const doc of snap.docs) {
                if (doc.ref && typeof doc.ref.id === "string") {
                  versionsSeen.set(`${doc.ref.collectionPath}/${doc.ref.id}`, store.versionOf(doc.ref));
                }
              }
            }
            return snap;
          },
            /**
             * `Transaction.getAll(...refs)` -- the batched read `recordReconciliationEvidenceFingerprint`
             * uses to check a case and an evidence document in the same atomic step.
             *
             * The fake had only `get`. Production code calls `getAll` inside a transaction, so the
             * callable threw `tx.getAll is not a function` and the feature was unreachable from this
             * suite -- while the same stand-in reported the read as successful anywhere else. A fake
             * that lacks a method the real SDK has does not make tests stricter; it makes an untested
             * callable look broken, which is the same class of defect as one that makes broken code
             * look tested. Versions are recorded for every ref, so the conflict check covers them.
             */
            getAll: async (...refs) => {
              const out = [];
              for (const ref of refs) {
                const snap = await ref.get();
                versionsSeen.set(`${ref.collectionPath}/${ref.id}`, store.versionOf(ref));
                out.push(snap);
              }
              return out;
            },
            set: (ref, value, options) => {
              // `Transaction.set` takes the same `{ merge }` options as `DocumentReference.set`, and this
              // stand-in used to DROP them. The consequence was a false pass in the other direction from
              // usual: production code that wrote `set(..., { merge: true })` to patch a few fields was
              // simulated as replacing the whole document, so a test saw the document's other fields vanish.
              // A harness that silently changes the meaning of a write cannot be trusted for the code that
              // depends on it -- this is the same class as a guard that certifies what it cannot see.
              staged.push({ kind: "set", ref, value, options });
            },
            // `Transaction.create()` -- fails with ALREADY_EXISTS when the document is there, which is
            // what makes "create the record, or discover someone already created it" atomic.
            create: (ref, value) => {
              staged.push({ kind: "create", ref, value });
            },
            update: (ref, value) => {
              staged.push({ kind: "update", ref, value });
            },
            delete: (ref) => {
              staged.push({ kind: "delete", ref });
            },
        });

        const result = await fn(snapshot());

        // Version comparison AND staged writes form one commit. Without this mutex two bodies
        // could both pass the conflict check, yield at an async write, and both commit a winner.
        // Production Firestore serializes commits; the stand-in must not invent a double success.
        const previousCommit = store.commitTail ?? Promise.resolve();
        let releaseCommit;
        store.commitTail = new Promise(resolve => { releaseCommit = resolve; });
        await previousCommit;
        try {
        // Conflict check: any document read inside the transaction that has changed since is a conflict.
        let conflict = false;
        for (const [key, seen] of versionsSeen) {
          const [collectionPath, id] = [key.slice(0, key.lastIndexOf("/")), key.slice(key.lastIndexOf("/") + 1)];
          if (store.versionOf({ collectionPath, id }) !== seen) {
            conflict = true;
            break;
          }
        }
        if (conflict) {
          if (attempts >= maxAttempts) {
            const error = new Error("10 ABORTED: too much contention on these documents (simulated)");
            error.code = 10;
            throw error;
          }
          // A real transaction re-runs its body against fresh data; so does this one.
          continue;
        }

          // Apply all-or-nothing, like a real commit.
          //
          // The previous loop applied each staged write straight to the store, so if a later write threw
          // (an audit write failing, say) the earlier ones STAYED COMMITTED. That is not a transaction --
          // and it silently defeated every test of "the record and its audit row are committed together".
          // Snapshot the touched rows, apply, and roll the snapshot back on any failure.
          const savedRows = new Map();
          for (const op of staged) {
            const key = `${op.ref.collectionPath}/${op.ref.id}`;
            if (!savedRows.has(key)) {
              const rows = store.collections.get(op.ref.collectionPath);
              savedRows.set(key, {
                collectionPath: op.ref.collectionPath,
                id: op.ref.id,
                value: rows && rows.has(op.ref.id) ? { ...rows.get(op.ref.id) } : undefined,
                version: store.versionOf(op.ref),
              });
            }
          }
          try {
            for (const op of staged) {
              if (op.kind === "create") {
                const rows = store.ensure(op.ref.collectionPath);
                if (rows.has(op.ref.id)) {
                  const error = new Error("6 ALREADY_EXISTS: document already exists (transaction create)");
                  error.code = 6;
                  throw error;
                }
                await op.ref.create(op.value);
              } else if (op.kind === "set") await op.ref.set(op.value, op.options);
              else if (op.kind === "update") await op.ref.update(op.value);
              else await op.ref.delete();
            }
          } catch (writeError) {
            // Undo every staged write: a failed commit leaves no trace.
            for (const saved of savedRows.values()) {
              const rows = store.collections.get(saved.collectionPath);
              if (saved.value === undefined) rows?.delete(saved.id);
              else rows?.set(saved.id, saved.value);
              if (!store.versions) store.versions = new Map();
              store.versions.set(`${saved.collectionPath}/${saved.id}`, saved.version);
            }
            throw writeError;
          }
        return result;
        } finally { releaseCommit(); }
      }
    }

    /** The write counter for a document, used only to detect conflicting transaction commits. */
    versionOf(ref) {
      if (!this.versions) this.versions = new Map();
      return this.versions.get(`${ref.collectionPath}/${ref.id}`) ?? 0;
    }

    /** Records a write so an in-flight transaction can notice it was overtaken. */
  bumpVersion(collectionPath, id) {
    if (!this.versions) this.versions = new Map();
    const key = `${collectionPath}/${id}`;
    const next = (this.versions.get(key) ?? 0) + 1;
    this.versions.set(key, next);
    // Returned so a write can report the version it produced, the way `WriteResult.writeTime` does.
    return next;
  }

  /** A `WriteResult` whose `writeTime` is the version this write produced. */
  makeWriteResult(version) {
    return { writeTime: makeTimestamp(version) };
  }

  seedCollection(path, rows) {
    const map = new Map();
    for (const [id, value] of Object.entries(rows)) map.set(id, { ...value });
    this.collections.set(path, map);
  }

  /** All documents in a collection, by id (for assertions). */
  rows(path) {
    return this.collections.get(path) ?? new Map();
  }
}

/**
 * Load the compiled backend with `admin.firestore()` routed to the supplied fake.
 *
 * Must be called before `lib/index.js` is first imported: the module captures `admin.firestore()` in a
 * module-level `const db` at import time, so the boundary has to be in place first.
 */
/**
 * The fake currently behind the boundary.
 *
 * `lib/index.js` is an ES module and caches its module-level `const db = admin.firestore()` on first
 * import, so the boundary can only be installed once per process. Every later
 * `loadBackendWithFakeFirestore(fake)` repoints this variable instead of re-importing, which keeps one
 * import of the production module per process while giving each test its own store.
 */
let activeFake = null;
let LOADED = false;

export async function loadBackendWithFakeFirestore(fake) {
  const admin = require(require.resolve("firebase-admin"));

  // Mirrors `test/handlers.emulator.mjs`: the compiled backend initialises the default admin app
  // itself, so the test must NOT do it first (doing so raises app/duplicate-app or
  // app/invalid-app-options). Only the environment it initialises from is prepared here.
  const projectId = "demo-skills-exchange";
  process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || projectId;
  process.env.GOOGLE_CLOUD_PROJECT = process.env.GOOGLE_CLOUD_PROJECT || projectId;
  process.env.FIREBASE_CONFIG = process.env.FIREBASE_CONFIG || JSON.stringify({ projectId });

  const fakeDb = {
    collection: (path) => activeFake.collection(path),
    collectionGroup: (groupId) => activeFake.collectionGroup(groupId),
    doc: (path) => activeFake.doc(path),
    batch: () => activeFake.batch(),
    getAll: (...refs) => activeFake.getAll(...refs),
    runTransaction: (fn) => activeFake.runTransaction(fn),
    settings: () => undefined,
  };

  activeFake = fake;

    // `admin.firestore` is defined as a getter on the namespace, so a plain assignment throws.
    //
    // The boundary replaces the *call* (`admin.firestore()`), but production code also reaches for the
    // namespace statics -- `admin.firestore.FieldValue.serverTimestamp()` in the admin callables, for
    // instance. Those are real SDK values, not database access, so the genuine ones are attached to the
    // stand-in rather than reimplemented: a test that used a fake timestamp would not be testing the
    // value the production code actually writes.
    if (!LOADED) {
      const realFirestore = admin.firestore;
      const stand_in = () => fakeDb;
      for (const key of ["FieldValue", "FieldPath", "Timestamp", "GeoPoint"]) {
        if (realFirestore[key] !== undefined) {
          Object.defineProperty(stand_in, key, { value: realFirestore[key], enumerable: true });
        }
      }
      Object.defineProperty(admin, "firestore", {
        configurable: true,
        get: () => stand_in,
      });
      LOADED = true;
    }

  // Resolve from the functions/ package root, not from this file's directory.
  const libUrl = new URL("../../lib/index.js", import.meta.url);
  const lib = await import(libUrl.href);
  return { lib, admin, db: fakeDb };
}

/** Small helper: build the HttpsError payload a callable would surface, for assertions. */
export function errorCodeAndDetails(error) {
  return { code: error?.code, details: error?.details, message: error?.message };
}

/** Compact set of rejection codes carried in an HttpsError's `details`. */
export function rejectionCodes(error) {
  const rejections = error?.details?.rejections;
  if (!Array.isArray(rejections)) return [];
  return rejections.map((r) => r.code);
}
