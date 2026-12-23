/**
 * Turns the milestones and issues collected from GitHub into the roadmap:
 * progress, forecast, dependencies and a status with its reasons.
 *
 * Pure functions, no I/O: the same input always gives the same result (the
 * simulation uses a fixed seed). The rules are explained for readers in
 * docs/ROADMAP.md and on the roadmap page; keep the three in step.
 */
export const RULES = {
  /** Effort points per difficulty label. The ratio follows the time issues took so far (docs/ROADMAP.md). */
  effort: { easy: 1, medium: 3, hard: 8 },
  defaultEffort: 3,
  /** Weeks of throughput the forecast draws from. */
  windowWeeks: 12,
  /** Less history than this gives no forecast. */
  minWeeks: 4,
  minCompleted: 5,
  /**
   * Share of the pace that goes into planned work. New issues keep arriving and
   * are worked on too. An assumption, to be reviewed once there is enough
   * recorded history (docs/ROADMAP.md).
   */
  plannedShare: 0.5,
  trials: 2000,
  /** Forecasts beyond this many weeks are reported as "later". */
  horizonWeeks: 156,
  /** Without enough done by then, time itself is a warning sign. */
  lateElapsed: 0.5,
  lateGap: 0.4,
};

export const STATUS = {
  'on-track': 'On Track',
  'at-risk': 'At Risk',
  behind: 'Behind Schedule',
  completed: 'Completed',
  upcoming: 'Upcoming',
  insufficient: 'Insufficient Data',
};

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const time = (iso) => Date.parse(iso);
const iso = (t) => new Date(t).toISOString();
/** GitHub stores a date for the deadline; the whole day counts. */
const endOfDay = (d) => time(`${d.slice(0, 10)}T23:59:59.999Z`);
const key = (repo, number) => `${repo}#${number}`;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

const level = (labels, prefix) => labels.find((l) => l.startsWith(prefix))?.slice(prefix.length).trim() ?? null;
export const difficulty = (issue) => level(issue.labels, 'difficulty:');
export const priority = (issue) => level(issue.labels, 'priority:');
export const points = (issue) => RULES.effort[difficulty(issue)] ?? RULES.defaultEffort;

/** Points and issues per 7-day week, counted back from `now`; the last entry is the most recent week. */
export function throughput(issues, now, weeks = RULES.windowWeeks) {
  const rows = Array.from({ length: weeks }, (_, i) => ({ start: iso(now - (weeks - i) * WEEK), opened: 0, closed: 0, points: 0 }));
  const at = (d) => weeks - 1 - Math.floor((now - time(d)) / WEEK);
  for (const x of issues) {
    const o = rows[at(x.createdAt)];
    if (o && time(x.createdAt) <= now) o.opened++;
    if (!x.completed || !x.closedAt || time(x.closedAt) > now) continue;
    const c = rows[at(x.closedAt)];
    if (c) {
      c.closed++;
      c.points += points(x);
    }
  }
  return rows;
}

export function velocity(issues, now) {
  const first = issues.length ? Math.min(...issues.map((x) => time(x.createdAt))) : now;
  // Weeks before the first issue say nothing about the pace of the repository.
  const weeks = Math.min(RULES.windowWeeks, Math.floor((now - first) / WEEK));
  const rows = weeks > 0 ? throughput(issues, now, weeks) : [];
  const completed = sum(rows, (r) => r.closed);
  const recent = rows.slice(-4);
  return {
    weeks,
    completed,
    samples: rows.map((r) => r.points),
    pointsPerWeek: weeks ? sum(rows, (r) => r.points) / weeks : 0,
    recentPointsPerWeek: recent.length ? sum(recent, (r) => r.points) / recent.length : 0,
    issuesPerWeek: weeks ? completed / weeks : 0,
    sufficient: weeks >= RULES.minWeeks && completed >= RULES.minCompleted,
  };
}

function random(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * When each milestone of a queue is done: past weeks are drawn at random, over
 * and over, and the 50 % and 85 % points of the results are returned. Quiet
 * weeks and busy weeks both take part, so an irregular pace widens the range.
 *
 * The queue is worked on in order. Work on a milestone does not begin before
 * its `from`, however fast the one before it was finished.
 *
 * @param {number[]} samples - Points available per past week.
 * @param {Array<{ from: number, essential: number, open: number }>} queue - `from` in weeks from now, work in points.
 * @returns {Array<{ essential: number, p50: number, p85: number }>} Weeks from now; Infinity beyond the horizon.
 */
export function simulate(samples, queue, { trials = RULES.trials, seed = 1 } = {}) {
  const next = random(seed);
  const results = queue.map(() => ({ essential: [], all: [] }));
  for (let t = 0; t < trials; t++) {
    const weeks = [];
    const rate = (w) => {
      while (weeks.length <= w) weeks.push(samples[Math.floor(next() * samples.length)]);
      return weeks[w];
    };
    let at = 0;
    const work = (amount) => {
      while (amount > 1e-9) {
        if (at >= RULES.horizonWeeks) return (at = Infinity);
        const week = Math.floor(at + 1e-9);
        const left = week + 1 - at;
        const p = rate(week);
        if (p * left >= amount) return (at += amount / p);
        amount -= p * left;
        at = week + 1;
      }
      return at;
    };
    queue.forEach((m, i) => {
      at = Math.max(at, m.from);
      results[i].essential.push(work(m.essential));
      results[i].all.push(work(m.open - m.essential));
    });
  }
  const pick = (list, q) => list[Math.min(list.length - 1, Math.ceil(q * list.length) - 1)];
  return results.map((r) => {
    r.essential.sort((x, y) => x - y);
    r.all.sort((x, y) => x - y);
    return { essential: pick(r.essential, 0.5), p50: pick(r.all, 0.5), p85: pick(r.all, 0.85) };
  });
}

const finite = (t) => (Number.isFinite(t) ? iso(t) : null);

/**
 * @param {object} source - The collected roadmap.json.
 * @param {{ runs: any[] }} [history] - Recorded snapshots (data/roadmap/history.json).
 */
export function buildRoadmap(source, history = { runs: [] }) {
  const now = time(source.collectedAt);
  const issueIndex = new Map();
  for (const r of source.repositories) for (const x of r.issues) issueIndex.set(key(r.name, x.number), { ...x, repository: r.name });

  const firstDue = new Map();
  for (const run of history.runs) for (const m of run.milestones) if (m.dueOn && !firstDue.has(key(m.repository, m.number))) firstDue.set(key(m.repository, m.number), m.dueOn);

  const milestones = [];
  const velocities = new Map();
  for (const repo of source.repositories) {
    const v = velocity(repo.issues, now);
    velocities.set(repo.name, v);
    const byDue = [...repo.milestones].sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999') || a.number - b.number);
    const list = byDue.map((m, i) => {
      const all = repo.issues.filter((x) => x.milestone === m.number);
      const open = all.filter((x) => x.state === 'open');
      const done = all.filter((x) => x.completed);
      // GitHub has no start date. Milestones of a repository are worked on in
      // the order of their deadlines, so one starts when the one before is due.
      const before = byDue.slice(0, i).filter((b) => b.dueOn && m.dueOn && b.dueOn < m.dueOn).pop();
      const start = Math.max(time(m.createdAt), before ? endOfDay(before.dueOn) : 0);
      const scope = { done: sum(done, points), open: sum(open, points) };
      const total = scope.done + scope.open;
      return {
        id: key(repo.name, `m${m.number}`),
        repository: repo.name,
        number: m.number,
        title: m.title,
        description: m.description || '',
        url: m.url,
        closed: m.state === 'closed',
        closedAt: m.closedAt,
        dueOn: m.dueOn,
        originalDueOn: firstDue.get(key(repo.name, m.number)) ?? m.dueOn,
        start: iso(start),
        // An assignment is no sign of work: issues are often assigned when they are created.
        started: done.length > 0 || now >= start,
        issues: [...open, ...done].map((x) => ({ ...x, repository: repo.name, points: points(x), difficulty: difficulty(x), priority: priority(x) })),
        open: open.length,
        done: done.length,
        high: open.filter((x) => priority(x) === 'high').length,
        points: { ...scope, essential: sum(open.filter((x) => priority(x) !== 'low'), points), total },
        progress: total ? scope.done / total : null,
        daysLeft: m.dueOn ? Math.ceil((endOfDay(m.dueOn) - now) / DAY) - 1 : null,
        overdue: Boolean(m.dueOn) && m.state !== 'closed' && open.length > 0 && now > endOfDay(m.dueOn),
        forecast: null,
        essentialForecast: null,
        dependencies: [],
        reasons: [],
      };
    });
    if (v.sufficient) {
      const queue = list.filter((m) => !m.closed && m.open);
      const sim = simulate(
        v.samples.map((p) => p * RULES.plannedShare),
        queue.map((m) => ({ from: m.started ? 0 : (time(m.start) - now) / WEEK, essential: m.points.essential, open: m.points.open })),
      );
      const at = (w) => now + w * WEEK;
      queue.forEach((m, i) => {
        m.essentialForecast = at(sim[i].essential);
        m.forecast = { p50: at(sim[i].p50), p85: at(sim[i].p85) };
      });
    }
    milestones.push(...list);
  }

  const byIssue = new Map();
  for (const m of milestones) for (const x of m.issues) byIssue.set(key(m.repository, x.number), m);

  // ------------------------------------------------------------ dependencies
  for (const m of milestones) {
    if (m.closed) continue;
    const edges = new Map();
    for (const x of m.issues) {
      if (x.state !== 'open') continue;
      for (const b of x.blockedBy) {
        const known = b.owner === source.owner ? issueIndex.get(key(b.repository, b.number)) : null;
        const target = known ? byIssue.get(key(b.repository, b.number)) : null;
        if (target === m) continue;
        const id = target?.id ?? `${b.owner}/${b.repository}#${b.number}`;
        if (!edges.has(id)) edges.set(id, { milestone: target ?? null, crossRepository: b.repository !== m.repository, links: [] });
        edges.get(id).links.push({ issue: x, blocker: { ...b, state: known?.state ?? b.state } });
      }
    }
    m.dependencies = [...edges.values()].map((e) => ({ ...e, open: e.links.filter((l) => l.blocker.state === 'open').length }));
  }

  // A milestone cannot be done before the work it waits for. Repeated until
  // nothing changes, so a delay travels along a chain of dependencies.
  const expected = (m, q) => m.forecast?.[q] ?? (m.dueOn ? Math.max(now, endOfDay(m.dueOn)) : null);
  for (let pass = 0; pass < milestones.length; pass++) {
    let changed = false;
    for (const m of milestones) {
      if (!m.forecast) continue;
      for (const d of m.dependencies) {
        if (!d.open || !d.milestone) continue;
        for (const q of ['p50', 'p85']) {
          const t = expected(d.milestone, q);
          if (t != null && t > m.forecast[q]) {
            m.forecast[q] = t;
            changed = true;
          }
        }
        const t = expected(d.milestone, 'p50');
        const essential = d.links.some((l) => l.blocker.state === 'open' && l.issue.priority !== 'low');
        if (essential && t != null && t > m.essentialForecast) {
          m.essentialForecast = t;
          m.waitsFor = d.milestone;
        }
      }
    }
    if (!changed) break;
  }

  // ------------------------------------------------------------ status
  for (const m of milestones) m.status = assess(m, velocities.get(m.repository), now);
  // Reported once, from the milestone that is late to those that wait for it.
  const late = new Set(milestones.filter((m) => m.status === 'behind').map((m) => m.id));
  for (const m of milestones) {
    if (['completed', 'behind'].includes(m.status)) continue;
    for (const d of m.dependencies) {
      if (!d.open || !d.milestone || !late.has(d.milestone.id)) continue;
      m.reasons.push({ risk: true, text: `Waits for “${d.milestone.title}” in ${d.milestone.repository}, which is behind schedule.` });
      if (m.status !== 'upcoming') m.status = 'at-risk';
    }
  }
  for (const m of milestones) {
    m.risk = !m.closed && m.reasons.some((r) => r.risk);
    m.forecast = m.forecast && { p50: finite(m.forecast.p50), p85: finite(m.forecast.p85) };
    delete m.essentialForecast;
    delete m.waitsFor;
  }

  const repositories = source.repositories.map((r) => {
    const own = milestones.filter((m) => m.repository === r.name);
    const open = r.issues.filter((x) => x.state === 'open');
    return {
      name: r.name,
      url: r.url,
      description: r.description,
      ...summary(own),
      openIssues: open.length,
      completedIssues: r.issues.filter((x) => x.completed).length,
      unplanned: open.filter((x) => x.milestone == null).map((x) => ({ ...x, repository: r.name, points: points(x), difficulty: difficulty(x), priority: priority(x) })),
      velocity: velocities.get(r.name),
      weekly: throughput(r.issues, now, 26),
    };
  });
  const everything = source.repositories.flatMap((r) => r.issues);
  return {
    collectedAt: source.collectedAt,
    owner: source.owner,
    milestones,
    repositories,
    overall: {
      ...summary(milestones),
      openIssues: sum(repositories, (r) => r.openIssues),
      completedIssues: sum(repositories, (r) => r.completedIssues),
      unplanned: sum(repositories, (r) => r.unplanned.length),
      velocity: velocity(everything, now),
      weekly: throughput(everything, now, 26),
    },
  };
}

function assess(m, v, now) {
  const say = (text, risk = false) => m.reasons.push({ risk, text });
  if (m.closed) return 'completed';
  if (m.done && !m.open) {
    say('Every issue is done; the milestone can be closed on GitHub.');
    return 'completed';
  }
  if (!m.dueOn) {
    say('The milestone has no due date.');
    return 'insufficient';
  }
  const due = endOfDay(m.dueOn);
  if (m.overdue) {
    say(`The due date has passed with ${m.open} open issue${m.open === 1 ? '' : 's'}.`, true);
    return 'behind';
  }

  let behind = false;
  if (m.forecast) {
    if (m.essentialForecast > due) {
      behind = true;
      if (m.waitsFor) say(`Cannot be done before “${m.waitsFor.title}” in ${m.waitsFor.repository}, which is expected only after this due date.`, true);
      else say('At the pace of the last weeks the work will not be done by the due date, even without its low-priority issues.', true);
    } else if (m.forecast.p50 > due) {
      say('Only fits before the due date if low-priority issues move to a later milestone.', true);
    } else if (m.forecast.p85 > due) {
      say('Fits before the due date at the usual pace, but not with a few slow weeks.', true);
    }
  }
  for (const d of m.dependencies) {
    if (!d.open) continue;
    if (!d.milestone) say(`Waits for ${d.links.filter((l) => l.blocker.state === 'open').map((l) => `${l.blocker.repository}#${l.blocker.number}`).join(', ')}, which is in no milestone.`, true);
    else if (!d.milestone.dueOn || d.milestone.dueOn.slice(0, 10) > m.dueOn.slice(0, 10)) say(`Waits for “${d.milestone.title}” in ${d.milestone.repository}, which is planned for later.`, true);
  }
  if (!m.open && !m.done) say('No issues are assigned to the milestone.');
  const elapsed = (now - time(m.start)) / Math.max(DAY, due - time(m.start));
  if (m.started && m.progress != null && elapsed >= RULES.lateElapsed && m.progress < elapsed - RULES.lateGap) {
    say(`${Math.round(elapsed * 100)}% of the time has passed, but ${Math.round(m.progress * 100)}% of the work is done.`, true);
  }

  if (!m.started) return 'upcoming';
  if (behind) return 'behind';
  if (m.reasons.some((r) => r.risk)) return 'at-risk';
  if (!m.forecast) {
    if (m.open) say(`Too little history for a forecast: ${v.completed} completed issue${v.completed === 1 ? '' : 's'} in ${v.weeks} full week${v.weeks === 1 ? '' : 's'}; ${RULES.minCompleted} in at least ${RULES.minWeeks} are needed.`);
    return 'insufficient';
  }
  say('The remaining work fits before the due date, also with slower weeks.');
  return 'on-track';
}

/** Counts and one status for a set of milestones. Only milestones with a due date are part of the plan. */
export function summary(milestones) {
  const plan = milestones.filter((m) => m.dueOn);
  const active = plan.filter((m) => !['completed', 'upcoming'].includes(m.status));
  const count = Object.fromEntries(Object.keys(STATUS).map((s) => [s, milestones.filter((m) => m.status === s).length]));
  const total = sum(plan, (m) => m.points.total);
  const has = (s) => active.some((m) => m.status === s);
  const judged = active.filter((m) => m.status !== 'insufficient').length;
  let status = 'on-track';
  if (has('behind')) status = 'behind';
  else if (has('at-risk')) status = 'at-risk';
  else if (!plan.length) status = 'insufficient';
  else if (!active.length) status = plan.every((m) => m.status === 'completed') ? 'completed' : 'upcoming';
  else if (judged * 2 < active.length) status = 'insufficient';
  return {
    status,
    count,
    points: { done: sum(plan, (m) => m.points.done), total },
    progress: total ? sum(plan, (m) => m.points.done) / total : null,
    plannedOpen: sum(plan, (m) => m.open),
    plannedDone: sum(plan, (m) => m.done),
    overdueIssues: sum(milestones.filter((m) => m.overdue), (m) => m.open),
    next: plan.filter((m) => m.status !== 'completed').sort((a, b) => a.dueOn.localeCompare(b.dueOn))[0] ?? null,
  };
}

/** What the weekly recording keeps: enough to see dates move and to compare forecasts with the outcome. */
export function snapshot(roadmap) {
  return {
    recordedAt: roadmap.collectedAt,
    points: roadmap.overall.points,
    milestones: roadmap.milestones
      .filter((m) => m.dueOn)
      .map((m) => ({
        repository: m.repository,
        number: m.number,
        title: m.title,
        dueOn: m.dueOn,
        closedAt: m.closedAt,
        status: m.status,
        issues: { open: m.open, done: m.done },
        points: { done: m.points.done, total: m.points.total },
        forecast: m.forecast,
      })),
  };
}
