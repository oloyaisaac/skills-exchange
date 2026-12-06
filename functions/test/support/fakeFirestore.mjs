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
  if (field === SENTINEL_DOC_ID) return data.__id;
  return data[field];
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

/** A snapshot map as `firebase-admin` exposes it: `.get(field)`, `.data()`, `.id`, `.exists`. */
function makeDocSnap(id, value) {
  const exists = value !== undefined && value !== null;
  const data = exists ? value : undefined;
  return {
    id,
    exists,
    ref: { id },
    data: () => (exists ? { ...data } : undefined),
    get: (field) => (exists ? data[field] : undefined),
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
  }

  where(field, op, value) {
    return new Query(
      this.store,
      this.collectionPath,
      [...this.filters, { field, op, value }],
      this.limitCount,
      this.order
    );
  }

  limit(n) {
    return new Query(this.store, this.collectionPath, this.filters, n, this.order);
  }

  orderBy(field, direction = "asc") {
    if (direction !== "asc" && direction !== "desc") {
      throw new Error(`FakeFirestore: unsupported orderBy direction ${direction}`);
    }
    return new Query(this.store, this.collectionPath, this.filters, this.limitCount, [
      ...this.order,
      { field, direction },
    ]);
  }

  _matchingEntries() {
    const rows = this.store.collections.get(this.collectionPath) ?? new Map();
    const matched = [];
    for (const [id, value] of rows) {
      const data = { ...value, __id: id };
      if (this.filters.every((f) => matchesFilter(data, f))) matched.push({ id, data });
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

    const ids = matched.map((entry) => entry.id);
    return this.limitCount === null ? ids : ids.slice(0, this.limitCount);
  }

  async get() {
    this.store.reads.push({
      collection: this.collectionPath,
      filters: this.filters,
      limit: this.limitCount,
      order: this.order,
    });
    const ids = this._matchingEntries();
    const docs = ids.map((id) => {
      this.store.queriedDocIds.add(id);
      return makeDocSnap(id, { ...this.store.collections.get(this.collectionPath).get(id) });
    });
    return makeQuerySnap(docs);
  }
}

class CollectionRef extends Query {
  constructor(store, path) {
    super(store, path, [], null, []);
  }

  doc(id) {
    return new DocRef(this.store, this.collectionPath, id);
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
  }

  collection(path) {
    return new CollectionRef(this.store, `${this.collectionPath}/${this.id}/${path}`);
  }

  async get() {
    this.store.reads.push({ doc: `${this.collectionPath}/${this.id}` });
    const rows = this.store.collections.get(this.collectionPath);
    const value = rows ? rows.get(this.id) : undefined;
    if (value !== undefined) this.store.queriedDocIds.add(this.id);
    return makeDocSnap(this.id, value === undefined ? undefined : { ...value });
  }

  async set(value) {
    this.store.ensure(this.collectionPath).set(this.id, { ...value });
    this.store.writes.push({ collection: this.collectionPath, id: this.id, value });
  }

  async update(value) {
    const rows = this.store.ensure(this.collectionPath);
    rows.set(this.id, { ...(rows.get(this.id) ?? {}), ...value });
    this.store.writes.push({ collection: this.collectionPath, id: this.id, value, update: true });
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
    return {
      set(ref, value) {
        ops.push(() => ref.set(value));
      },
      update(ref, value) {
        ops.push(() => ref.update(value));
      },
      delete(ref) {
        ops.push(() => {
          const rows = store.collections.get(ref.collectionPath);
          if (rows) rows.delete(ref.id);
        });
      },
      async commit() {
        for (const op of ops) await op();
      },
    };
  }

  async runTransaction(fn) {
    return fn({
      get: (ref) => ref.get(),
      set: (ref, value) => ref.set(value),
      update: (ref, value) => ref.update(value),
    });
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
    doc: (path) => activeFake.doc(path),
    batch: () => activeFake.batch(),
    getAll: (...refs) => activeFake.getAll(...refs),
    runTransaction: (fn) => activeFake.runTransaction(fn),
    settings: () => undefined,
  };

  activeFake = fake;

  // `admin.firestore` is defined as a getter on the namespace, so a plain assignment throws.
  if (!LOADED) {
    Object.defineProperty(admin, "firestore", {
      configurable: true,
      get: () => () => fakeDb,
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
