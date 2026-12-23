import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadmap, simulate, snapshot, throughput, velocity, points } from '../scripts/lib/roadmap-model.js';
import { fetchRoadmap, githubClient, normalizeIssue } from '../scripts/lib/roadmap-source.js';
import { headline, remaining, roadmapPages } from '../src/pages/roadmap.js';
import { setBase } from '../src/html.js';

const NOW = '2027-01-10T12:00:00.000Z';
const day = (n) => new Date(Date.parse(NOW) + n * 86_400_000).toISOString();
let nextNumber = 100;
const issue = (o = {}) => ({ number: nextNumber++, title: 'Issue', url: 'https://x/i', state: 'open', completed: false, createdAt: day(-90), closedAt: null, milestone: null, labels: [], assigned: false, blockedBy: [], ...o });
const done = (at, o = {}) => issue({ state: 'closed', completed: true, closedAt: day(at), ...o });
const milestone = (number, due, o = {}) => ({ number, title: `M${number}`, description: '', url: 'https://x/m', state: 'open', dueOn: due == null ? null : day(due), createdAt: day(-20), closedAt: null, ...o });
const repo = (name, milestones, issues) => ({ name, url: `https://github.com/Avenx-JS/${name}`, description: '', milestones, issues });
const source = (...repositories) => ({ schemaVersion: 1, collectedAt: NOW, owner: 'Avenx-JS', repositories });
/** `n` medium issues (3 points each) completed in every one of the last 12 weeks. */
const pace = (n) => Array.from({ length: 12 * n }, (_, i) => done(-(Math.floor(i / n) * 7 + 3)));
const blockedBy = (repository, x) => ({ owner: 'Avenx-JS', repository, number: x.number, title: x.title, url: x.url, state: x.state });
const only = (r, i = 0) => r.milestones[i];
const risks = (m) => m.reasons.filter((x) => x.risk).map((x) => x.text).join(' ');

test('effort comes from the difficulty label, medium without one', () => {
  assert.deepEqual([['difficulty:easy'], ['difficulty:medium'], ['difficulty:hard'], []].map((labels) => points({ labels })), [1, 3, 8, 3]);
});

test('throughput counts completed work only, in weeks back from now', () => {
  const rows = throughput([done(-1, { labels: ['difficulty:hard'] }), done(-8), issue({ state: 'closed', closedAt: day(-1) }), done(-400)], Date.parse(NOW), 2);
  assert.deepEqual(rows.map((r) => [r.closed, r.points]), [[1, 3], [1, 8]]);
});

test('velocity ignores the time before the first issue and needs enough history', () => {
  const v = velocity([done(-1, { createdAt: day(-15) }), done(-1, { createdAt: day(-15) })], Date.parse(NOW));
  assert.equal(v.weeks, 2);
  assert.equal(v.pointsPerWeek, 3);
  assert.equal(v.sufficient, false);
  assert.equal(velocity(pace(1), Date.parse(NOW)).sufficient, true);
  assert.equal(velocity([], Date.parse(NOW)).sufficient, false);
});

test('simulate: steady pace is exact, start dates hold, no pace never ends', () => {
  const [a, b] = simulate([10], [{ from: 0, essential: 5, open: 10 }, { from: 3, essential: 5, open: 5 }]);
  assert.ok(Math.abs(a.essential - 0.5) < 1e-6 && Math.abs(a.p50 - 1) < 1e-6 && Math.abs(a.p85 - 1) < 1e-6);
  assert.ok(Math.abs(b.p50 - 3.5) < 1e-6);
  assert.equal(simulate([0], [{ from: 0, essential: 1, open: 1 }], { trials: 5 })[0].p50, Infinity);
  const [uneven] = simulate([0, 0, 0, 40], [{ from: 0, essential: 40, open: 40 }]);
  assert.ok(uneven.p85 > uneven.p50 * 1.5, 'irregular weeks widen the range');
  assert.deepEqual(simulate([0, 5, 9], [{ from: 0, essential: 9, open: 30 }]), simulate([0, 5, 9], [{ from: 0, essential: 9, open: 30 }]));
});

// Half of 2 issues * 3 points = 3 planned points per week.
const planned = (n, o = {}) => Array.from({ length: n }, () => issue({ milestone: 1, ...o }));

test('on track, at risk and behind follow from remaining work and time, not from the issue ratio', () => {
  const run = (due, issues) => only(buildRoadmap(source(repo('a', [milestone(1, due)], [...pace(2), ...issues]))));
  const good = run(30, planned(2));
  assert.equal(good.status, 'on-track');
  assert.equal(good.progress, 0, 'nothing is done yet, and that is fine');
  const late = run(14, planned(8));
  assert.equal(late.status, 'behind');
  assert.match(risks(late), /will not be done/);
  // The same work, but most of it can be moved.
  const movable = run(14, [...planned(1), ...planned(7, { labels: ['priority:low'] })]);
  assert.equal(movable.status, 'at-risk');
  assert.match(risks(movable), /low-priority/);
  // Nearly everything closed, one large piece left: the ratio looks good, the schedule is not.
  const ratio = run(3, [...Array.from({ length: 9 }, () => done(-2, { milestone: 1, labels: ['difficulty:easy'] })), issue({ milestone: 1, labels: ['difficulty:hard'] })]);
  assert.ok(ratio.done / (ratio.done + ratio.open) === 0.9 && ratio.status === 'behind');
});

test('uneven weeks make a tight milestone at risk', () => {
  const history = [1, 3, 5, 7, 9, 11].flatMap((w) => Array.from({ length: 4 }, () => done(-(w * 7 + 3))));
  const m = only(buildRoadmap(source(repo('a', [milestone(1, 20)], [...history, ...planned(2)]))));
  assert.equal(m.status, 'at-risk');
  assert.match(risks(m), /slow weeks/);
});

test('completed, upcoming, overdue and insufficient', () => {
  const r = buildRoadmap(source(repo('a', [
    milestone(1, -5, { state: 'closed', closedAt: day(-6) }), milestone(2, 40), milestone(3, 90), milestone(4, null), milestone(5, -1),
  ], [...pace(2), done(-7, { milestone: 1 }), issue({ milestone: 3, assigned: true }), issue({ milestone: 5 })])));
  const s = Object.fromEntries(r.milestones.map((m) => [m.number, m]));
  assert.equal(s[1].status, 'completed');
  assert.equal(s[3].status, 'upcoming');
  assert.equal(s[4].status, 'insufficient');
  assert.equal(s[5].status, 'behind');
  assert.equal(s[5].overdue, true);
  assert.equal(r.overall.overdueIssues, 1);
  assert.equal(r.overall.status, 'behind');
  assert.equal(remaining(s[5]), '1 day over');

  const fresh = only(buildRoadmap(source(repo('b', [milestone(1, 40)], [issue({ milestone: 1, createdAt: day(-3) })]))));
  assert.equal(fresh.status, 'insufficient');
  assert.equal(fresh.forecast, null);
  // Without a forecast the calendar still counts.
  const slow = only(buildRoadmap(source(repo('b', [milestone(1, 5)], [issue({ milestone: 1, createdAt: day(-3) })]))));
  assert.equal(slow.status, 'at-risk');
  assert.match(risks(slow), /of the time has passed/);
});

test('the due date counts until the end of the day', () => {
  const m = only(buildRoadmap(source(repo('a', [milestone(1, 0)], [...pace(20), issue({ milestone: 1 })]))));
  assert.equal(m.daysLeft, 0);
  assert.equal(m.overdue, false);
});

test('an all-done milestone is complete before it is closed; not-planned issues are no work', () => {
  const m = only(buildRoadmap(source(repo('a', [milestone(1, 10)], [done(-1, { milestone: 1 }), issue({ milestone: 1, state: 'closed', closedAt: day(-1) })]))));
  assert.equal(m.status, 'completed');
  assert.deepEqual([m.done, m.open, m.points.total], [1, 0, 3]);
});

test('dependencies across repositories move forecasts and raise risks', () => {
  const blocker = issue({ milestone: 1 });
  const upstream = (due) => repo('core', [milestone(1, due)], [...pace(2), blocker, ...planned(8)]);
  const downstream = (due) => repo('editor', [milestone(1, due)], [...pace(20), issue({ milestone: 1, blockedBy: [blockedBy('core', blocker)] })]);
  const get = (a, b) => buildRoadmap(source(upstream(a), downstream(b)));

  const blocked = get(14, 30).milestones[1];
  assert.equal(blocked.status, 'behind');
  assert.match(risks(blocked), /Cannot be done before “M1” in core/);

  const late = get(14, 80);
  assert.equal(late.milestones[0].status, 'behind');
  assert.equal(late.milestones[1].status, 'at-risk');
  assert.match(risks(late.milestones[1]), /behind schedule/);
  assert.ok(late.milestones[1].forecast.p50 >= late.milestones[0].forecast.p50, 'cannot finish before its blocker');
  assert.equal(late.milestones[1].dependencies[0].crossRepository, true);

  assert.match(risks(get(120, 100).milestones[1]), /planned for later/);
  assert.equal(get(120, 130).milestones[1].status, 'on-track');

  const unplanned = issue();
  const r = buildRoadmap(source(repo('a', [milestone(1, 60)], [...pace(4), unplanned, issue({ milestone: 1, blockedBy: [blockedBy('a', unplanned)] })])));
  assert.equal(only(r).status, 'at-risk');
  assert.match(risks(only(r)), /in no milestone/);
  assert.equal(r.overall.unplanned, 1);
});

test('circular dependencies end, and finished blockers do not count', () => {
  const a = issue({ milestone: 1 });
  const b = issue({ milestone: 2, blockedBy: [blockedBy('a', a)] });
  a.blockedBy.push(blockedBy('a', b));
  assert.equal(buildRoadmap(source(repo('a', [milestone(1, 60), milestone(2, 90)], [...pace(4), a, b]))).milestones.length, 2);
  const finished = done(-3);
  const m = only(buildRoadmap(source(repo('a', [milestone(1, 60)], [...pace(4), finished, issue({ milestone: 1, blockedBy: [blockedBy('a', finished)] })]))));
  assert.equal(m.status, 'on-track');
  assert.equal(m.dependencies[0].open, 0);
});

test('snapshots keep the first due date visible after it moved', () => {
  const at = (due) => source(repo('a', [milestone(1, due)], [...pace(2), ...planned(1)]));
  const first = snapshot(buildRoadmap(at(20)));
  const moved = only(buildRoadmap(at(50), { runs: [first] }));
  assert.equal(moved.originalDueOn, day(20));
  assert.equal(moved.dueOn, day(50));
  assert.deepEqual(first.points, { done: 0, total: 3 });
});

test('pages cover every status and escape text from GitHub', () => {
  setBase('/');
  const roadmap = buildRoadmap(source(repo('a', [milestone(1, 14, { title: '<img src=x>', description: '<script>x</script>' }), milestone(2, 60)], [...pace(2), ...planned(8, { title: '<b>bold</b>' })]), repo('b', [], [])));
  const pages = roadmapPages({ roadmap, history: { runs: [] }, status: null, repositories: [] });
  assert.deepEqual(pages.map((p) => p.path), ['roadmap/', 'roadmap/a/', 'roadmap/b/']);
  const html = pages.map((p) => p.body).join('');
  assert.doesNotMatch(html, /<img src=x>|<script>|<b>bold/);
  assert.match(html, /Behind Schedule/);
  assert.match(headline(roadmap.overall), /1 active milestone: 1 behind schedule/);
  assert.match(roadmapPages({ roadmap, history: { runs: [] }, status: { status: 'failed', reason: 'GitHub answered 502' }, repositories: [] })[0].body, /could not be read/);
});

test('fetchRoadmap follows pages and keeps what the model needs', async () => {
  const raw = (number, o = {}) => ({ number, title: 't', url: 'u', state: 'OPEN', stateReason: null, createdAt: NOW, closedAt: null, milestone: { number: 1 }, labels: { nodes: [{ name: 'difficulty:easy' }] }, assignees: { totalCount: 1 }, blockedBy: { nodes: [{ number: 9, title: 'b', url: 'u', state: 'CLOSED', repository: { name: 'core', owner: { login: 'Avenx-JS' } } }] }, ...o });
  const query = async (text, { after }) =>
    /milestones\(/.test(text)
      ? { repository: { url: 'u', description: 'd', milestones: { pageInfo: { hasNextPage: false }, nodes: [{ number: 1, title: 'M', state: 'OPEN', dueOn: NOW, createdAt: NOW, closedAt: null, url: 'u', description: '' }] } } }
      : { repository: { issues: after ? { pageInfo: { hasNextPage: false }, nodes: [raw(2)] } : { pageInfo: { hasNextPage: true, endCursor: 'c' }, nodes: [raw(1)] } } };
  const { repositories } = await fetchRoadmap(query, { repositories: ['a'] });
  assert.deepEqual(repositories[0].issues.map((x) => x.number), [1, 2]);
  assert.equal(repositories[0].milestones[0].state, 'open');
  assert.deepEqual(repositories[0].issues[0].blockedBy[0], { repository: 'core', owner: 'Avenx-JS', number: 9, title: 'b', url: 'u', state: 'closed' });
  assert.equal(normalizeIssue(raw(3, { state: 'CLOSED', stateReason: 'NOT_PLANNED' })).completed, false);
  assert.equal(normalizeIssue(raw(3, { state: 'CLOSED', stateReason: 'COMPLETED' })).completed, true);
});

test('the client retries server errors, not refused credentials', async () => {
  const client = (answers) => {
    let calls = 0;
    const fetchImpl = async () => answers[calls++];
    return { query: githubClient('t', { fetchImpl, delayMs: 0 }), calls: () => calls };
  };
  const ok = { ok: true, json: async () => ({ data: { x: 1 } }) };
  const flaky = client([{ ok: false, status: 502 }, ok]);
  assert.deepEqual(await flaky.query('q'), { x: 1 });
  assert.equal(flaky.calls(), 2);
  const denied = client([{ ok: false, status: 401 }, ok]);
  await assert.rejects(denied.query('q'), /401/);
  assert.equal(denied.calls(), 1);
});
