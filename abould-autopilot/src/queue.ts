import fs from "node:fs";
import path from "node:path";
import type { BugRecord, DevOwner, Severity, TaskItem, TasksDocument } from "./types.ts";

const SEV_RANK: Record<Severity, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export class TaskQueue {
  private tasks: TaskItem[];

  constructor(doc: TasksDocument) {
    this.tasks = doc.tasks.map((t) => ({ ...t }));
  }

  static fromFile(tasksPath: string): TaskQueue {
    const doc = JSON.parse(fs.readFileSync(tasksPath, "utf-8")) as TasksDocument;
    return new TaskQueue(doc);
  }

  save(tasksPath: string): void {
    fs.mkdirSync(path.dirname(tasksPath), { recursive: true });
    fs.writeFileSync(tasksPath, JSON.stringify({ tasks: this.tasks }, null, 2), "utf-8");
  }

  all(): TaskItem[] {
    return this.tasks;
  }

  getById(id: string): TaskItem | undefined {
    return this.tasks.find((t) => t.id === id);
  }

  setStatus(id: string, status: TaskItem["status"]): void {
    const t = this.getById(id);
    if (t) t.status = status;
  }

  areDependenciesDone(task: TaskItem): boolean {
    return (task.depends_on ?? []).every((depId) => {
      const dep = this.getById(depId);
      return dep?.status === "done";
    });
  }

  nextReadyForOwner(owner: DevOwner, designReady: boolean): TaskItem | undefined {
    return this.tasks.find((t) => {
      if (t.owner !== owner || t.status !== "queued") return false;
      if (owner === "frontend" && !designReady) return false;
      return this.areDependenciesDone(t);
    });
  }

  hasPendingWork(): boolean {
    return this.tasks.some((t) => t.status === "queued" || t.status === "in_progress");
  }

  isAllFinished(): boolean {
    return this.tasks.every((t) => t.status === "done" || t.status === "parked");
  }

  summary(): Record<string, number> {
    const counts: Record<string, number> = { queued: 0, in_progress: 0, done: 0, failed: 0, blocked: 0, parked: 0 };
    for (const t of this.tasks) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
    }
    return counts;
  }
}

/**
 * Convert routed bugs into prioritized fix tasks:
 * - Critical bugs block other fix work until resolved.
 * - High bugs run in parallel across distinct owners, ordered by severity per owner.
 */
export function buildFixTasksFromBugs(
  bugs: BugRecord[],
  existingTasks: TaskItem[],
): TaskItem[] {
  const activeBugs = bugs
    .filter((b) => b.owner !== "unclear" && b.status !== "confirmed_fixed" && b.status !== "parked")
    .sort((a, b) => (SEV_RANK[a.severity] ?? 99) - (SEV_RANK[b.severity] ?? 99));

  const criticalIds = activeBugs.filter((b) => b.severity === "critical").map((b) => b.id);
  const fixTasks: TaskItem[] = [];

  for (const bug of activeBugs) {
    const owner = bug.owner as DevOwner;
    // Match suspect files to ownership globs from existing tasks if available, else default owner root
    const matchedGlobs = new Set<string>();
    for (const sf of bug.suspect_files ?? []) {
      const ownerTask = existingTasks.find((t) => t.owner === owner && t.owns.length > 0);
      if (sf) matchedGlobs.add(sf);
      else if (ownerTask) matchedGlobs.add(ownerTask.owns[0]);
    }
    if (matchedGlobs.size === 0) {
      const fallback = owner === "frontend" ? ["web/**"] : owner === "backend" ? ["api/**"] : ["db/**", "infra/**"];
      for (const g of fallback) matchedGlobs.add(g);
    }

    const dependsOn = bug.severity !== "critical" && criticalIds.length > 0 ? [...criticalIds] : [];
    const regTest = bug.regression_test || `qa/regression/${bug.finding}.spec.ts`;

    fixTasks.push({
      id: bug.id,
      title: `Fix ${bug.severity.toUpperCase()} bug ${bug.id}: ${bug.title ?? bug.finding}`,
      owner,
      owns: Array.from(matchedGlobs),
      reqs: [],
      depends_on: dependsOn,
      done_when: [
        `Expected behavior holds: ${bug.expected}`,
        `Regression test passes: ${regTest}`,
        "All existing owner tests pass without skipping or deleting tests",
      ],
      verify: [regTest.endsWith(".py") ? `python3 -m unittest ${regTest}` : `npx playwright test ${regTest}`],
      estimate_min: 20,
      status: "queued",
      bug_id: bug.id,
      regression_test: regTest,
    });
  }

  return fixTasks;
}
