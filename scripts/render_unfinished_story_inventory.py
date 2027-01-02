#!/usr/bin/env python3
"""Validate and render the auditable unfinished-story inventory from its JSON companion.

The JSON is the typed source for the human-readable Markdown. This renderer also checks that the
inventory's canonical fields still match prd.json and that the requested-vs-canonical count is
reported honestly; it never synthesizes a missing PRD story.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
INVENTORY_DIR = ROOT / "docs" / "triage"


def fail(message: str) -> None:
    raise SystemExit(f"unfinished-story inventory: {message}")


def normalized_source_value(value):
    """Blank source fields are represented as unknown/null in the inventory."""
    if value is None or value == "" or value == [] or value == {}:
        return None
    return value


def fence(text: str) -> str:
    longest = max((len(match.group(0)) for match in re.finditer(r"`+", text)), default=0)
    marker = "`" * max(3, longest + 1)
    return f"{marker}text\n{text}\n{marker}"


def render_value(value, *, empty_message: str = "Unknown — not recorded in the source PRD; not inferred.") -> str:
    if value is None or value == "":
        return empty_message
    if isinstance(value, bool):
        return "Yes" if value else "No"
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
        except json.JSONDecodeError:
            decoded = None
        if isinstance(decoded, list):
            return (
                "*The PRD stores this field as a JSON-encoded array string. The inventory JSON keeps "
                "the original source string; decoded items are shown here for readability.*\n\n"
                + render_value(decoded, empty_message=empty_message)
            )
        return fence(value)
    if isinstance(value, list):
        if not value:
            return empty_message
        if len(value) == 1 and isinstance(value[0], str):
            try:
                decoded = json.loads(value[0])
            except json.JSONDecodeError:
                decoded = None
            if isinstance(decoded, list):
                return render_value(value[0], empty_message=empty_message)
        rendered = []
        for index, item in enumerate(value, start=1):
            if isinstance(item, (str, list, dict)):
                rendered.append(f"**Item {index}**\n\n{render_value(item, empty_message=empty_message)}")
            else:
                rendered.append(f"**Item {index}**\n\n{fence(json.dumps(item, ensure_ascii=False, indent=2))}")
        return "\n\n".join(rendered)
    return fence(json.dumps(value, ensure_ascii=False, indent=2))


def table_cell(value: str) -> str:
    return str(value).replace("|", "\\|").replace("\n", " ")


def main() -> None:
    # Snapshot filenames are labels, not freshness guarantees: an imported or future-dated artifact may
    # sort after the current one. Render the newest JSON whose recorded source hash matches current PRD
    # bytes, leaving every non-matching snapshot untouched.
    prd_bytes = (ROOT / "prd.json").read_bytes()
    actual_sha = hashlib.sha256(prd_bytes).hexdigest()
    candidates = sorted(INVENTORY_DIR.glob("unfinished_story_inventory_*.json"), reverse=True)
    if not candidates:
        fail("no unfinished_story_inventory_*.json found")
    json_path = None
    for candidate in candidates:
        try:
            candidate_inventory = json.loads(candidate.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if candidate_inventory.get("source_prd_sha256") == actual_sha:
            json_path = candidate
            break
    if json_path is None:
        fail("no inventory JSON has a source_prd_sha256 matching current prd.json; refresh provenance")
    markdown_path = json_path.with_suffix(".md")

    prd = json.loads(prd_bytes)
    inventory = json.loads(json_path.read_text(encoding="utf-8"))
    prd_stories = prd["stories"]
    prd_by_id = {story["id"]: story for story in prd_stories}
    if len(prd_by_id) != len(prd_stories):
        fail("prd.json contains duplicate story IDs")
    if inventory.get("source_prd_sha256") != actual_sha:
        fail("source_prd_sha256 does not match current prd.json; refresh the inventory provenance")

    unfinished = {story["id"]: story for story in prd_stories if story.get("status") != "DONE"}
    inventory_stories = inventory.get("stories", [])
    inventory_by_id = {story["id"]: story for story in inventory_stories}
    if len(inventory_by_id) != len(inventory_stories):
        fail("inventory contains duplicate story IDs")
    if set(inventory_by_id) != set(unfinished):
        missing = sorted(set(unfinished) - set(inventory_by_id))
        extra = sorted(set(inventory_by_id) - set(unfinished))
        fail(f"inventory IDs do not equal canonical non-DONE IDs; missing={missing}, extra={extra}")
    category_e = inventory.get("category_E_unresolved", {})
    if (category_e.get("state") != "UNRESOLVED" or category_e.get("defined") is not False or
            category_e.get("definition") is not None or category_e.get("assigned_story_ids") != []):
        fail("E must remain undefined and unassigned; do not invent a fifth category")
    if any(record.get("category") not in "ABCD" for record in inventory_stories):
        fail("story records may only use the confirmed A-D categories; E remains unassigned")

    test_fields = (
        "verification", "unit_tests", "integration_tests", "security_tests",
        "test_results", "independent_verification", "evidence_required", "verification_note",
    )
    for story_id, record in inventory_by_id.items():
        source = unfinished[story_id]
        for field in ("title", "status", "priority"):
            if record.get(field) != source.get(field):
                fail(f"{story_id}: {field} differs from prd.json")
        source_dependencies = source.get("depends_on", [])
        if isinstance(source_dependencies, str):
            source_dependencies = json.loads(source_dependencies)
        expected_dependencies = [
            {"id": dep_id, "status": prd_by_id.get(dep_id, {}).get("status"),
             "title": prd_by_id.get(dep_id, {}).get("title")}
            for dep_id in source_dependencies
        ]
        if record.get("dependencies") != expected_dependencies:
            fail(f"{story_id}: dependency snapshot differs from prd.json")
        source_acceptance = source.get("acceptance_criteria")
        if source_acceptance in (None, "", []):
            expected_acceptance = []
        elif isinstance(source_acceptance, str):
            expected_acceptance = [source_acceptance]
        else:
            expected_acceptance = source_acceptance
        if record.get("acceptance_criteria") != expected_acceptance:
            fail(f"{story_id}: acceptance criteria differ from prd.json")
        if record.get("acceptance_criteria_recorded") != bool(expected_acceptance):
            fail(f"{story_id}: acceptance_criteria_recorded flag is inconsistent")
        if record.get("source_files_likely_affected") != source.get("files_likely_affected"):
            fail(f"{story_id}: source_files_likely_affected differs from prd.json")
        evidence = record.get("tests_and_evidence", {})
        for field in test_fields:
            if normalized_source_value(evidence.get(field)) != normalized_source_value(source.get(field)):
                fail(f"{story_id}: tests_and_evidence.{field} differs from prd.json")

    if inventory.get("requested_story_count") != 169:
        fail("requested_story_count must remain 169")
    if inventory.get("inventory_record_count") != len(inventory_stories):
        fail("inventory_record_count does not match stories array")
    done_count = sum(story.get("status") == "DONE" for story in prd_stories)
    if inventory.get("authoritative_prd_story_count") != len(prd_stories):
        fail("authoritative_prd_story_count does not match prd.json")
    if inventory.get("authoritative_prd_done_count") != done_count:
        fail("authoritative_prd_done_count does not match prd.json")
    if inventory.get("authoritative_prd_unfinished_count") != len(unfinished):
        fail("authoritative_prd_unfinished_count does not match prd.json")
    reconciliation = inventory.get("count_reconciliation", {})
    if reconciliation.get("unique_prd_ids") != len(prd_by_id) or reconciliation.get("duplicate_prd_ids") != []:
        fail("count_reconciliation PRD ID counts do not match prd.json")
    unfinished_status_counts = {
        status: sum(story.get("status") == status for story in unfinished.values())
        for status in sorted({story.get("status") for story in unfinished.values()})
    }
    if reconciliation.get("status_breakdown") != unfinished_status_counts:
        fail("count_reconciliation status_breakdown does not match unfinished PRD stories")
    if inventory.get("inventory_complete_for_requested_169") is not False:
        fail("the unresolved 168-vs-169 discrepancy must remain explicit")

    category_counts = {category: sum(r["category"] == category for r in inventory_stories) for category in "ABCD"}
    startability_counts = {
        category: sum(r["category"] == category and r["can_start_full_story_now"] for r in inventory_stories)
        for category in "ABCD"
    }
    if inventory.get("category_counts") != category_counts:
        fail("category_counts does not match the stories array")
    if inventory.get("full_story_startability_counts") != startability_counts:
        fail("full_story_startability_counts does not match the stories array")

    status_counts = {}
    for story in prd_stories:
        status = story.get("status", "UNKNOWN")
        status_counts[status] = status_counts.get(status, 0) + 1
    if inventory.get("status_counts") != status_counts:
        fail("status_counts does not match prd.json")

    lines = [
        "# Unfinished Story Inventory (A–D)",
        "",
        f"- **Snapshot label:** {inventory['inventory_date']}",
        f"- **Canonical source:** `{inventory['source_prd']}`",
        f"- **PRD SHA-256:** `{actual_sha}`",
        f"- **Git HEAD at snapshot:** `{inventory.get('source_git_head_at_snapshot', 'unknown')}`",
        f"- **Source worktree modified:** {inventory.get('source_prd_worktree_modified_at_snapshot', 'unknown')}",
        "",
        ("**Snapshot-date provenance — unresolved:** " + inventory.get("date_reconciliation", {}).get("note", "No separate date reconciliation was recorded.")),
        "",
        "This is the readable companion to the JSON inventory beside it. The PRD hash identifies the exact source bytes; "
        "the listed Git HEAD alone does not, because the PRD had uncommitted edits at snapshot time. The inventory includes "
        "every canonical PRD story whose status is not `DONE`. The request for 169 remains unresolved against 168 canonical "
        "non-DONE records; no 169th story is invented.",
        "",
        "## Count reconciliation",
        "",
        "| Measure | Count |",
        "|---|---:|",
        f"| Requested unfinished stories | {inventory['requested_story_count']} |",
        f"| Canonical PRD stories | {len(prd_stories)} |",
        f"| Canonical `DONE` stories | {sum(s.get('status') == 'DONE' for s in prd_stories)} |",
        f"| Canonical non-`DONE` stories / inventory records | {len(unfinished)} / {len(inventory_stories)} |",
        f"| Unique canonical PRD IDs | {len(prd_by_id)} |",
        "",
        inventory["count_reconciliation"]["result"],
        "",
        inventory["count_reconciliation"].get("task_note_caveat", ""),
        "",
        "Requirement-file IDs absent from the PRD: "
        + (", ".join(f"`{x}`" for x in inventory["count_reconciliation"].get("requirement_file_ids_not_in_prd", [])) or "none found"),
        "",
        "Task-file identifiers absent from the PRD (historical cross-references; not established as current stories): "
        + (", ".join(f"`{x}`" for x in inventory["count_reconciliation"].get("task_file_identifiers_not_in_prd", [])) or "none found"),
        "",
        "### PRD status counts",
        "",
        "| Status | Stories |",
        "|---|---:|",
    ]
    lines.extend(f"| `{status}` | {count} |" for status, count in sorted(status_counts.items()))
    lines.extend([
        "",
        "## Provisional A–D triage",
        "",
        "These classifications are repository triage, not owner-approved product policy. They do not authorize production "
        "actions, provider calls, money movement, worker eligibility, service activation, or a pilot.",
        "",
        "| Category | Definition | Stories | Full stories startable now |",
        "|---|---|---:|---:|",
    ])
    for category in "ABCD":
        lines.append(
            f"| **{category}** | {table_cell(inventory['category_definitions'][category])} | "
            f"{category_counts[category]} | {startability_counts[category]} |"
        )
    lines.extend([
        "",
        "| A–D total | Stories |",
        "|---|---:|",
        f"| Total inventoried | {len(inventory_stories)} |",
        "",
        "## E — unresolved (not a fifth category)",
        "",
        "E is deliberately **undefined and unassigned**. The user directed that no category E definition or story assignment be invented.",
        "",
        f"- State: `{category_e['state']}`",
        f"- Definition: {category_e['definition'] if category_e['definition'] is not None else 'not supplied'}.",
        f"- Assigned story IDs: {', '.join(category_e['assigned_story_ids']) if category_e['assigned_story_ids'] else 'none'}.",
        "",
        "### Planning and evidence rules",
        "",
    ])
    lines.extend(f"- {rule}" for rule in inventory["planning_and_evidence_rules"])
    lines.extend([
        "",
        "## Quick index",
        "",
        "| ID | Story | Status | Priority | Category | Dependencies | Full story startable | Effort range |",
        "|---|---|---|---|---|---|---|---|",
    ])
    for record in inventory_stories:
        dependencies = ", ".join(dep["id"] for dep in record["dependencies"]) or "—"
        effort = record.get("effort_estimate", {}).get("range") or "Unknown"
        lines.append(
            f"| `{record['id']}` | {table_cell(record['title'])} | `{record['status']}` | "
            f"`{record.get('priority') or 'Unknown'}` | **{record['category']}** | "
            f"{table_cell(dependencies)} | {'Yes' if record['can_start_full_story_now'] else 'No'} | {table_cell(effort)} |"
        )

    lines.extend(["", "## Per-story records", ""])
    for record in inventory_stories:
        lines.extend([
            f"### `{record['id']}` — {record['title']}",
            "",
            f"- **Status:** `{record['status']}`",
            f"- **Priority:** `{record.get('priority') or 'Unknown — not recorded'}`",
            f"- **Category:** **{record['category']}**",
            "",
            "**Category rationale (provisional)**",
            "",
            render_value(record.get("category_rationale")),
            "",
            "**Dependencies**",
            "",
        ])
        if record.get("dependencies"):
            for dependency in record["dependencies"]:
                lines.append(
                    f"- `{dependency['id']}` — `{dependency.get('status') or 'Unknown'}` — "
                    f"{dependency.get('title') or 'Unknown title'}"
                )
        else:
            lines.append("- None recorded in the canonical PRD.")
        lines.extend([
            "",
            "**Files named by the canonical PRD (as recorded; not proof of changed files)**",
            "",
            render_value(
                record.get("source_files_likely_affected"),
                empty_message="No files_likely_affected value was recorded in the source PRD."
            ),
            "",
            "**Acceptance criteria**",
            "",
            f"Recorded in PRD: {'Yes' if record['acceptance_criteria_recorded'] else 'No / unknown'}.",
            "",
            render_value(record.get("acceptance_criteria"), empty_message="No acceptance criteria recorded in the source PRD field."),
            "",
            "**Test and evidence status (source PRD fields, copied as recorded)**",
            "",
        ])
        for field in test_fields:
            lines.extend([
                f"- **{field}:**",
                "",
                render_value(record.get("tests_and_evidence", {}).get(field)),
                "",
            ])
        lines.extend([
            "**Specific blockers recorded by the inventory extraction**",
            "",
        ])
        blockers = record.get("specific_blockers", [])
        if blockers:
            for blocker in blockers:
                lines.extend([
                    f"- Source field: `{blocker.get('source_field', 'unknown')}`",
                    "",
                    render_value(blocker.get("text")),
                    "",
                ])
        else:
            lines.append("No specific blocker entry extracted; this is not an owner-confirmed statement that no blockers exist.")
            lines.append("")
        estimate = record.get("effort_estimate") or {}
        lines.extend([
            "**Startability**",
            "",
            f"- Full story can start now: **{'Yes' if record['can_start_full_story_now'] else 'No'}**",
            f"- Safe scoped repository work can start now: **{'Yes' if record['safe_scoped_work_can_start_now'] else 'No'}**",
            "- Scope/conditions:",
            "",
            render_value(record.get("start_now_scope")),
            "",
            "**Effort estimate (low-confidence engineering triage; not an owner estimate)**",
            "",
            render_value(estimate),
            "",
            "**Likely operating-cost drivers (not prices or budgets)**",
            "",
            render_value(record.get("operating_costs"), empty_message="No cost drivers recorded; costs were not invented."),
            "",
            "---",
            "",
        ])

    markdown = "\n".join(lines).rstrip() + "\n"
    markdown_path.write_text(markdown, encoding="utf-8")
    heading_ids = re.findall(r"^### `([^`]+)` — ", markdown, flags=re.MULTILINE)
    expected_ids = [record["id"] for record in inventory_stories]
    if heading_ids != expected_ids:
        fail("rendered Markdown per-story headings do not match JSON story order/IDs")
    print(
        f"Rendered {markdown_path.relative_to(ROOT)}: {len(heading_ids)} story records; "
        f"A–D {category_counts}; full-story startability {startability_counts}; PRD hash verified."
    )


if __name__ == "__main__":
    try:
        main()
    except (KeyError, TypeError, ValueError, json.JSONDecodeError) as error:
        fail(str(error))
