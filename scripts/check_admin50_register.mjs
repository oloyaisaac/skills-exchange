import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const path = resolve("docs/verification/ADMIN50_EXECUTION_REGISTER.json");
const register = JSON.parse(readFileSync(path, "utf8"));
const allowedStatuses = ["NOT_STARTED", "IN_PROGRESS", "TESTING", "BLOCKED", "DONE"];
const allowedPriorities = ["P0", "P1", "P2"];
const expectedIds = Array.from({ length: 50 }, (_, index) => `ADMIN50-${String(index + 1).padStart(3, "0")}`);
const requiredKeys = [
  "id", "group", "title", "description", "priority", "dependencies", "status",
  "modules_files", "acceptance_criteria", "required_tests", "actual_test_evidence",
  "commit_sha", "blocker", "cross_links",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const tasks = register.tasks;
assert(Array.isArray(tasks), "tasks must be an array");
assert(tasks.length === 50, `expected 50 tasks, found ${tasks.length}`);
assert(JSON.stringify(register.metadata.allowed_statuses) === JSON.stringify(allowedStatuses), "allowed status list changed");
assert(register.metadata.status_counts.total === 50, "metadata status total must equal 50");

const taskIds = tasks.map((task) => task.id);
assert(JSON.stringify(taskIds) === JSON.stringify(expectedIds), "task IDs must be exactly ADMIN50-001 through ADMIN50-050 in order");

const statusCounts = Object.fromEntries(allowedStatuses.map((status) => [status, 0]));
const groupCounts = new Map(register.metadata.groups.map((group) => [group, 0]));
const byId = new Map(tasks.map((task) => [task.id, task]));

for (const task of tasks) {
  for (const key of requiredKeys) assert(Object.hasOwn(task, key), `${task.id} is missing ${key}`);
  assert(task.title.trim().length > 0, `${task.id} has an empty title`);
  assert(task.description.trim().length > 0, `${task.id} has an empty description`);
  assert(allowedStatuses.includes(task.status), `${task.id} has an unsupported status ${task.status}`);
  assert(allowedPriorities.includes(task.priority), `${task.id} has an unsupported priority ${task.priority}`);
  assert(Array.isArray(task.dependencies), `${task.id} dependencies must be an array`);
  assert(Array.isArray(task.modules_files) && task.modules_files.length > 0, `${task.id} modules_files must be a non-empty array`);
  assert(Array.isArray(task.acceptance_criteria) && task.acceptance_criteria.length > 0, `${task.id} acceptance_criteria must be a non-empty array`);
  assert(Array.isArray(task.required_tests) && task.required_tests.length > 0, `${task.id} required_tests must be a non-empty array`);
  assert(Array.isArray(task.actual_test_evidence), `${task.id} actual_test_evidence must be an array`);
  assert(Array.isArray(task.cross_links) && task.cross_links.length > 0, `${task.id} cross_links must be a non-empty array`);
  assert(task.commit_sha === null || /^[0-9a-f]{40}$/.test(task.commit_sha), `${task.id} commit_sha must be null or a full SHA`);
  assert(task.status === "DONE" ? task.blocker === null : typeof task.blocker === "string" && task.blocker.trim().length > 0,
    `${task.id} blocker must be null only for DONE tasks and a clear string otherwise`);
  assert(!(task.status === "NOT_STARTED" && task.actual_test_evidence.length > 0), `${task.id} is NOT_STARTED but claims actual test evidence`);
  statusCounts[task.status] += 1;
  assert(groupCounts.has(task.group), `${task.id} uses an unknown task group`);
  groupCounts.set(task.group, groupCounts.get(task.group) + 1);
  for (const dependency of task.dependencies) {
    assert(byId.has(dependency), `${task.id} references unknown dependency ${dependency}`);
    assert(dependency !== task.id, `${task.id} cannot depend on itself`);
  }
}

for (const group of register.metadata.groups) {
  assert(groupCounts.get(group) === 10, `${group} must contain exactly 10 tasks`);
}
for (const status of allowedStatuses) {
  assert(register.metadata.status_counts[status] === statusCounts[status], `status count mismatch for ${status}`);
}

const visiting = new Set();
const visited = new Set();
function visit(id) {
  if (visiting.has(id)) throw new Error(`dependency cycle includes ${id}`);
  if (visited.has(id)) return;
  visiting.add(id);
  for (const dependency of byId.get(id).dependencies) visit(dependency);
  visiting.delete(id);
  visited.add(id);
}
for (const id of expectedIds) visit(id);

console.log(`ADMIN50 register OK: ${tasks.length} tasks; ${register.metadata.groups.length} groups; statuses ${JSON.stringify(statusCounts)}; dependency graph acyclic.`);
