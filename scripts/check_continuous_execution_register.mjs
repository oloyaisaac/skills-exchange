#!/usr/bin/env node
/**
 * Validate the continuous execution register against the protected master PRD and its
 * preserved 168-row Kampala source tracker. Read-only: this checker never edits either source.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const readBytes = (path) => readFileSync(resolve(root, path));
const readJson = (path) => JSON.parse(readBytes(path).toString("utf8"));
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => {
  console.error(`FAIL continuous execution register: ${message}`);
  process.exitCode = 1;
};
const sameJson = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const sameMap = (left, right) => {
  if (left === null || typeof left !== "object" || Array.isArray(left)) return false;
  const leftEntries = Object.entries(left).sort(([a], [b]) => a.localeCompare(b));
  const rightEntries = Object.entries(right).sort(([a], [b]) => a.localeCompare(b));
  return sameJson(leftEntries, rightEntries);
};
const sorted = (values) => [...values].sort((a, b) => String(a).localeCompare(String(b)));
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const registerPath = "docs/verification/CONTINUOUS_EXECUTION_REGISTER.json";
const prdPath = "prd.json";
const register = readJson(registerPath);
const prdBytes = readBytes(prdPath);
const prd = JSON.parse(prdBytes.toString("utf8"));
const prdHash = sha256(prdBytes);

if (register.metadata?.master_prd_sha256 !== prdHash) {
  fail(`PRD SHA-256 differs (register ${register.metadata?.master_prd_sha256 ?? "missing"}; current ${prdHash}); reconcile the register deliberately.`);
}
if (register.metadata?.master_prd_path !== prdPath) fail("master_prd_path must remain prd.json");
if (typeof register.metadata?.initialization_policy !== "string" ||
    !register.metadata.initialization_policy.trim()) {
  fail("metadata.initialization_policy must explain how the new execution baseline differs from PRD status");
}
if (!Array.isArray(prd.stories) || !Array.isArray(register.prd_snapshot?.story_index)) {
  fail("the PRD and register must both contain story arrays");
  process.exit(process.exitCode);
}

const dependencyList = (story) => {
  let value = story.depends_on ?? [];
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = [value];
    }
  }
  if (!Array.isArray(value)) value = [value];
  return value.map((dependency) => String(dependency)).filter(Boolean);
};

function dependencyCycles(stories, dependenciesById) {
  let nextIndex = 0;
  const indexById = new Map();
  const lowById = new Map();
  const stack = [];
  const onStack = new Set();
  const cycles = [];

  const visit = (id) => {
    indexById.set(id, nextIndex);
    lowById.set(id, nextIndex);
    nextIndex += 1;
    stack.push(id);
    onStack.add(id);

    for (const dependency of dependenciesById.get(id) ?? []) {
      if (!dependenciesById.has(dependency)) continue;
      if (!indexById.has(dependency)) {
        visit(dependency);
        lowById.set(id, Math.min(lowById.get(id), lowById.get(dependency)));
      } else if (onStack.has(dependency)) {
        lowById.set(id, Math.min(lowById.get(id), indexById.get(dependency)));
      }
    }

    if (lowById.get(id) !== indexById.get(id)) return;
    const component = [];
    let member;
    do {
      member = stack.pop();
      onStack.delete(member);
      component.push(member);
    } while (member !== id);
    const selfCycle = component.length === 1 &&
      (dependenciesById.get(component[0]) ?? []).includes(component[0]);
    if (component.length > 1 || selfCycle) cycles.push(sorted(component));
  };

  for (const story of stories) if (!indexById.has(story.id)) visit(story.id);
  return cycles.sort((left, right) => left[0].localeCompare(right[0]));
}

const sourceStories = prd.stories;
const snapshotStories = register.prd_snapshot.story_index;
const sourceById = new Map(sourceStories.map((story) => [story.id, story]));
if (sourceById.size !== sourceStories.length) fail("master PRD contains duplicate story IDs");
if (snapshotStories.length !== sourceStories.length) {
  fail(`story index has ${snapshotStories.length} entries; master PRD has ${sourceStories.length}`);
}

const statusCounts = {};
const priorityCounts = {};
let dependencyEdges = 0;
const missingDependencies = [];
const dependenciesById = new Map();
for (let index = 0; index < sourceStories.length; index += 1) {
  const story = sourceStories[index];
  const entry = snapshotStories[index];
  const dependencies = dependencyList(story);
  dependenciesById.set(story.id, dependencies);
  statusCounts[story.status] = (statusCounts[story.status] ?? 0) + 1;
  priorityCounts[story.priority] = (priorityCounts[story.priority] ?? 0) + 1;
  dependencyEdges += dependencies.length;
  for (const dependency of dependencies) {
    if (!sourceById.has(dependency)) missingDependencies.push(`${story.id}->${dependency}`);
  }
  if (!entry) continue;
  if (entry.sequence !== index + 1 || entry.story_id !== story.id ||
      entry.source_prd_status !== story.status || entry.priority !== story.priority ||
      !sameJson(entry.depends_on, dependencies)) {
    fail(`story snapshot differs from master PRD at sequence ${index + 1} (${story.id})`);
  }
}
const stableStatusCounts = Object.fromEntries(Object.entries(statusCounts).sort(([a], [b]) => a.localeCompare(b)));
const stablePriorityCounts = Object.fromEntries(Object.entries(priorityCounts).sort(([a], [b]) => a.localeCompare(b)));
const cycles = dependencyCycles(sourceStories, dependenciesById);
const openStories = sourceStories.filter((story) => story.status !== "DONE");
const openIds = new Set(openStories.map((story) => story.id));
const openWithOpenDependencies = openStories.filter((story) =>
  dependencyList(story).some((dependency) => openIds.has(dependency)));
const openWithoutOpenDependencies = openStories.filter((story) =>
  !dependencyList(story).some((dependency) => openIds.has(dependency)));
const doneStories = sourceStories.filter((story) => story.status === "DONE");
if (sourceStories.length !== 403 || sourceById.size !== 403) fail("expected exactly 403 unique master story objects");
if (register.prd_snapshot.story_count !== sourceStories.length) fail("story_count does not match the master PRD");
if (!sameMap(register.prd_snapshot.status_counts, stableStatusCounts)) fail("status_counts do not match the master PRD");
if (!sameMap(register.prd_snapshot.priority_counts, stablePriorityCounts)) fail("priority_counts do not match the master PRD");
if (register.prd_snapshot.dependency_audit?.edge_count !== dependencyEdges ||
    !sameJson(register.prd_snapshot.dependency_audit?.missing_ids, sorted(missingDependencies)) ||
    missingDependencies.length !== 0 ||
    register.prd_snapshot.dependency_audit?.open_stories_with_open_dependencies !== openWithOpenDependencies.length ||
    register.prd_snapshot.dependency_audit?.open_stories_without_open_dependencies !== openWithoutOpenDependencies.length ||
    !sameJson(register.prd_snapshot.dependency_audit?.cycle_components, cycles)) {
  fail("dependency audit differs from the master PRD or contains missing references");
}

const doneIds = new Set(doneStories.map((story) => story.id));
const completedList = Array.isArray(prd.completed_stories) ? prd.completed_stories : [];
const listedDone = new Set(completedList);
const completedCounts = new Map();
for (const id of completedList) completedCounts.set(id, (completedCounts.get(id) ?? 0) + 1);
const duplicateCompletedIds = sorted([...completedCounts].filter(([, count]) => count > 1).map(([id]) => id));
const unknownCompletedIds = sorted([...listedDone].filter((id) => !sourceById.has(id)));
const listedNotDone = sorted([...listedDone].filter((id) => !doneIds.has(id)));
const doneOmitted = sorted([...doneIds].filter((id) => !listedDone.has(id)));
const completionAudit = register.prd_snapshot.completed_stories_audit;
if (openStories.length !== 168 || doneIds.size !== 235 ||
    register.prd_snapshot.done_story_objects !== doneIds.size ||
    register.prd_snapshot.non_done_story_objects !== openStories.length) {
  fail("DONE/non-DONE census differs from the master PRD");
}
if (completionAudit?.declared_id_count !== completedList.length ||
    completionAudit?.declared_unique_ids !== listedDone.size ||
    !sameJson(completionAudit?.duplicate_ids, duplicateCompletedIds) ||
    !sameJson(completionAudit?.unknown_ids, unknownCompletedIds) ||
    !sameJson(completionAudit?.listed_not_done_ids, listedNotDone) ||
    !sameJson(completionAudit?.done_objects_omitted_from_list, doneOmitted)) {
  fail("completed_stories discrepancy was not preserved exactly");
}

const blockedStoryIds = sorted(sourceStories.filter((story) => story.status === "BLOCKED").map((story) => story.id));
if (!sameJson(sorted(Array.isArray(prd.blocked_stories) ? prd.blocked_stories : []), blockedStoryIds) ||
    !sameJson(register.prd_snapshot.blocked_story_ids, blockedStoryIds)) {
  fail("blocked_stories metadata differs from story-object statuses");
}

const tracker = register.tracker_reconciliation;
const trackerPath = tracker?.source_file;
if (!trackerPath) fail("tracker_reconciliation.source_file is required");
else {
  const trackerBytes = readBytes(trackerPath);
  const trackerHash = sha256(trackerBytes);
  if (tracker?.source_sha256 !== trackerHash) {
    fail(`tracker SHA-256 differs (register ${tracker?.source_sha256 ?? "missing"}; current ${trackerHash}); reconcile deliberately.`);
  }
  const trackerText = trackerBytes.toString("utf8");
  const lines = trackerText.split(/\r?\n/);
  const expectedHeader = "| ID | Description | Priority | Category | Current status | PRD status | Dependencies | Files affected | Implementation notes | Tests executed | Evidence | Commit SHA | Blocker | Next action |";
  const headerIndex = lines.findIndex((line) => line.trim() === expectedHeader);
  if (headerIndex < 0) fail("the source tracker table header was not found");
  const trackerRows = new Map();
  if (headerIndex >= 0) {
    for (let index = headerIndex + 1; index < lines.length; index += 1) {
      const line = lines[index];
      if (!line.startsWith("|")) break;
      if (line.startsWith("|---")) continue;
      const cells = line.split("|");
      const id = (cells[1] ?? "").trim().replaceAll("`", "");
      const sourceStatus = (cells[6] ?? "").trim().replaceAll("`", "");
      if (!id) {
        fail(`tracker table row ${index + 1} has no story ID`);
        continue;
      }
      if (trackerRows.has(id)) fail(`tracker contains duplicate row ${id}`);
      trackerRows.set(id, sourceStatus);
    }
  }
  const expectedOpen = new Map(openStories.map((story) => [story.id, story.status]));
  const missing = sorted([...expectedOpen.keys()].filter((id) => !trackerRows.has(id)));
  const extra = sorted([...trackerRows.keys()].filter((id) => !expectedOpen.has(id)));
  const mismatched = sorted([...expectedOpen].filter(([id, status]) => trackerRows.get(id) !== status)
    .map(([id]) => id));
  if (trackerRows.size !== tracker?.row_count || trackerRows.size !== 168 || missing.length || extra.length || mismatched.length ||
      !sameJson(tracker?.missing_ids, missing) || !sameJson(tracker?.extra_ids, extra) ||
      !sameJson(tracker?.status_mismatch_ids, mismatched)) {
    fail(`tracker reconciliation differs (rows=${trackerRows.size}, missing=${missing.length}, extra=${extra.length}, status mismatches=${mismatched.length})`);
  }
}

const executionItems = register.execution_items;
const allowedTaskStates = new Set([
  "QUEUED",
  "IN_PROGRESS",
  "LOCAL_TESTING",
  "LOCAL_VERIFIED_SCOPE_LIMITED",
  "BLOCKED",
  "OWNER_DECISION_REQUIRED",
]);
const allowedKinds = new Set(["PRD_STORY", "CROSS_CUTTING_REVIEW"]);
if (!Array.isArray(executionItems) || executionItems.length === 0) fail("execution_items must be a non-empty array");
const itemIds = new Set();
const storyExecutionByPrdId = new Map();
const prdStoryItems = [];
const reviewItems = [];
for (let index = 0; index < (executionItems?.length ?? 0); index += 1) {
  const item = executionItems[index];
  const expectedId = `EXEC-${String(index + 1).padStart(3, "0")}`;
  if (item.sequence !== index + 1 || item.id !== expectedId) fail(`execution item ${index + 1} must be numbered ${expectedId}`);
  if (itemIds.has(item.id)) fail(`duplicate execution item id ${item.id}`);
  itemIds.add(item.id);
  if (!allowedKinds.has(item.kind)) fail(`${item.id} has unknown kind ${item.kind}`);
  if (!allowedTaskStates.has(item.execution_status)) fail(`${item.id} has an unknown execution status ${item.execution_status}`);
  if (item.execution_status === "DONE") fail(`${item.id} cannot use DONE; PRD story status and execution-slice evidence are separate`);
  if (!Array.isArray(item.prd_story_ids) || !Array.isArray(item.related_prd_story_ids) || !Array.isArray(item.depends_on)) {
    fail(`${item.id} must explicitly declare prd_story_ids, related_prd_story_ids, and depends_on arrays`);
    continue;
  }
  if (item.kind === "PRD_STORY") {
    if (item.prd_story_ids.length !== 1 || item.related_prd_story_ids.length !== 0) {
      fail(`${item.id} must map to exactly one source story and no secondary story links`);
      continue;
    }
    const storyId = item.prd_story_ids[0];
    const source = sourceById.get(storyId);
    if (!source || source.status === "DONE") {
      fail(`${item.id} must reference one known non-DONE PRD story (${storyId})`);
      continue;
    }
    if (storyExecutionByPrdId.has(storyId)) fail(`non-DONE story ${storyId} has multiple execution items`);
    storyExecutionByPrdId.set(storyId, item.id);
    prdStoryItems.push(item);
    if (!sameMap(item.prd_status_snapshot, { [storyId]: source.status })) {
      fail(`${item.id} PRD status snapshot for ${storyId} differs from prd.json`);
    }
    if (item.title_snapshot !== source.title || item.priority_snapshot !== source.priority ||
        !sameJson(item.source_dependencies, dependencyList(source))) {
      fail(`${item.id} title/priority/dependency snapshot differs from ${storyId}`);
    }
  } else {
    if (item.prd_story_ids.length !== 0 || item.related_prd_story_ids.length === 0) {
      fail(`${item.id} cross-cutting review must have no owned story IDs and at least one related PRD story ID`);
    }
    const related = item.related_prd_story_ids;
    if (new Set(related).size !== related.length) fail(`${item.id} contains duplicate related PRD story IDs`);
    const relatedSnapshot = {};
    for (const storyId of related) {
      const source = sourceById.get(storyId);
      if (!source) fail(`${item.id} references unknown related PRD story ${storyId}`);
      else relatedSnapshot[storyId] = source.status;
    }
    if (!sameMap(item.prd_status_snapshot, relatedSnapshot)) {
      fail(`${item.id} related PRD status snapshot differs from prd.json`);
    }
    if (item.source_dependencies?.length) fail(`${item.id} cross-cutting review cannot invent PRD source dependencies`);
    reviewItems.push(item);
  }
  if (typeof item.evidence_boundary !== "string" || !item.evidence_boundary.trim()) {
    fail(`${item.id} must state an evidence boundary`);
  }
  for (const dependency of item.depends_on) {
    if (typeof dependency !== "string" || !executionItems.some((candidate) => candidate.id === dependency)) {
      fail(`${item.id} has unknown execution dependency ${dependency}`);
    }
  }
}

if (prdStoryItems.length !== openStories.length) {
  fail(`expected one PRD_STORY execution item for each of ${openStories.length} non-DONE stories; found ${prdStoryItems.length}`);
}
if (!sameJson(prdStoryItems.map((item) => item.prd_story_ids[0]), openStories.map((story) => story.id))) {
  fail("PRD_STORY items must preserve the master PRD's story order without dropping or reordering records");
}
if (reviewItems.length !== 1) fail(`expected one separate cross-cutting review item; found ${reviewItems.length}`);
for (const item of prdStoryItems) {
  const story = sourceById.get(item.prd_story_ids[0]);
  const expectedDependencies = dependencyList(story)
    .filter((dependency) => openIds.has(dependency))
    .map((dependency) => storyExecutionByPrdId.get(dependency));
  if (!sameJson(item.depends_on, expectedDependencies)) {
    fail(`${item.id} execution dependencies do not match its unfinished PRD dependencies`);
  }
}
if (process.exitCode) process.exit(process.exitCode);
console.log(`PASS continuous execution register: ${sourceById.size} PRD IDs, ${openStories.length} exact tracker/story slices, ${dependencyEdges} dependency references (${cycles.length} cycle component(s) preserved), ${executionItems.length} numbered execution items; PRD/tracker remain authoritative.`);
