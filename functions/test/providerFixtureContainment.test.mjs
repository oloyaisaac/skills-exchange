import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const repoFile = (relative) => readFileSync(new URL(`../../${relative}`, import.meta.url), "utf8");

test("fictional provider and chat/job seed data are no longer compiled into the repository bootstrap", () => {
  const repository = repoFile("app/src/main/java/com/example/data/repository/SkillsExchangeRepository.kt");
  const viewModel = repoFile("app/src/main/java/com/example/ui/viewmodel/SkillsExchangeViewModel.kt");

  for (const token of ["seedInitialDataIfNeeded", "initialProviders", "initialJobs", "initialChatMessages", "initialEndorsements"]) {
    assert.equal(repository.includes(token), false, `${token} must not reintroduce demo bootstrap data`);
    assert.equal(viewModel.includes(token), false, `${token} must not be invoked at app startup`);
  }
  for (const fictionalName of ["Elena Rostova", "Marcus Vance", "Maya Lin"]) {
    assert.equal(repository.includes(fictionalName), false, `${fictionalName} is not a real local provider record`);
  }
});

test("known legacy synthetic provider and job IDs are excluded from user-facing Room feeds", () => {
  const daos = repoFile("app/src/main/java/com/example/data/db/Daos.kt");
  assert.ok(daos.includes("fun getApprovedProviders()"));
  assert.ok(daos.includes("fun getJobsVisibleTo(viewerUid: String)"));
  for (let id = 1; id <= 8; id++) {
    assert.ok(daos.includes(`'prov_${id}'`), `legacy provider prov_${id} stays excluded`);
  }
  for (let id = 1; id <= 6; id++) {
    assert.ok(daos.includes(`'job_${id}'`), `legacy sample job job_${id} stays excluded`);
  }
});

// Keep this test independent of Android/JUnit; it is a source-contract check, not an Android DAO execution.
