/**
 * Roadmap: how well the planned milestones of all repositories are on
 * schedule. Everything shown comes from GitHub milestones and issues through
 * scripts/lib/roadmap-model.js; the page adds no data of its own.
 */
import { esc, url, icon, panel, statTile, pageHeader, empty, fmtInt, fmtDate } from '../html.js';
import { lineChart, sparkline } from '../charts.js';
import { RULES, STATUS } from '../../scripts/lib/roadmap-model.js';

const DAY = 86_400_000;
const TONE = { 'on-track': ['good', 'ok'], 'at-risk': ['warning', 'warn'], behind: ['critical', 'fail'], completed: ['accent', 'ok'], upcoming: ['neutral', 'clock'], insufficient: ['neutral', 'question'] };
const plural = (n, one, many = `${one}s`) => `${fmtInt(n)} ${n === 1 ? one : many}`;
const oneDecimal = (n) => (Math.round(n * 10) / 10).toLocaleString('en-US');
const pct = (p) => (p == null ? '—' : `${Math.floor(p * 100)}%`);

export function statusBadge(status) {
  const [tone, ic] = TONE[status];
  return `<span class="badge badge-${tone}">${icon(ic)}${esc(STATUS[status])}</span>`;
}

export function progressBar(progress, status, label) {
  return `<span class="meter progress progress-${status}" role="img" aria-label="${esc(`${label}: ${pct(progress)} done`)}"><span style="width:${Math.max(0, Math.min(100, (progress ?? 0) * 100)).toFixed(1)}%"></span></span>`;
}

export const milestonePath = (m) => `roadmap/${m.repository}/#milestone-${m.number}`;
const milestoneLink = (m) => `<a class="ms-name" href="${url(milestonePath(m))}">${esc(m.title)}</a>`;
const repoLink = (name) => `<a href="${url(`roadmap/${name}/`)}">${esc(name)}</a>`;

export function remaining(m) {
  if (m.daysLeft == null) return '—';
  if (m.daysLeft < 0) return `${plural(-m.daysLeft, 'day')} over`;
  if (m.daysLeft === 0) return 'due today';
  return m.daysLeft < 70 ? plural(m.daysLeft, 'day') : plural(Math.round(m.daysLeft / 7), 'week');
}

function forecastText(m) {
  if (!m.forecast) return '<span class="faint">no forecast</span>';
  if (!m.forecast.p50) return 'beyond 3 years';
  const a = fmtDate(m.forecast.p50);
  const b = m.forecast.p85 ? fmtDate(m.forecast.p85) : 'open';
  return `${a}${a === b ? '' : `<div class="faint small">up to ${b}</div>`}`;
}

const dueText = (m) =>
  `${m.dueOn ? fmtDate(m.dueOn) : '<span class="faint">no date</span>'}${m.originalDueOn && m.dueOn && m.originalDueOn.slice(0, 10) !== m.dueOn.slice(0, 10) ? `<div class="faint small">first ${fmtDate(m.originalDueOn)}</div>` : ''}`;

const reasonList = (m, onlyRisks = false) => {
  const list = m.reasons.filter((r) => !onlyRisks || r.risk);
  return list.length ? `<ul class="reasons">${list.map((r) => `<li${r.risk ? ' class="risk"' : ''}>${icon(r.risk ? 'warn' : 'info')}<span>${esc(r.text)}</span></li>`).join('')}</ul>` : '';
};

const table = (cls, head, rows) => `<div class="table-wrap"><table class="table ${cls}"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;

function milestoneTable(list, { repository = true, finished = false } = {}) {
  const head = `${repository ? '<th>Repository</th>' : ''}<th>Milestone</th><th>Status</th><th>Progress</th><th class="num">Open</th><th>Due</th>${finished ? '<th>Completed</th>' : '<th>Time left</th><th>Forecast</th>'}`;
  return table(
    'milestones',
    head,
    list
      .map(
        (m) => `<tr>
      ${repository ? `<td>${repoLink(m.repository)}</td>` : ''}
      <td>${milestoneLink(m)}</td>
      <td>${statusBadge(m.status)}${m.risk && m.status === 'upcoming' ? ' <span class="tag tag-warn">risk</span>' : ''}</td>
      <td class="progress-cell">${progressBar(m.progress, m.status, m.title)}<span class="small muted">${pct(m.progress)} · ${fmtInt(m.points.done)} of ${plural(m.points.total, 'point')}</span></td>
      <td class="num">${fmtInt(m.open)}</td>
      <td class="nowrap">${dueText(m)}</td>
      ${finished ? `<td class="nowrap">${m.closedAt ? fmtDate(m.closedAt) : 'not closed yet'}</td>` : `<td class="nowrap${m.daysLeft < 0 ? ' late' : ''}">${remaining(m)}</td><td class="nowrap">${forecastText(m)}</td>`}
    </tr>`,
      )
      .join(''),
  );
}

// ------------------------------------------------------------ timeline
function timeline(roadmap) {
  const now = Date.parse(roadmap.collectedAt);
  // Finished milestones leave the timeline a month after their date.
  const shown = roadmap.milestones.filter((m) => m.dueOn && !(m.status === 'completed' && now - Date.parse(m.closedAt ?? m.dueOn) > 30 * DAY));
  if (!shown.length) return empty('No milestone has a due date.');
  const first = new Date(Math.min(now, ...shown.map((m) => Date.parse(m.start))));
  const last = new Date(Math.max(now, ...shown.map((m) => Date.parse(m.dueOn))));
  const t0 = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1);
  const t1 = Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 1);
  const x = (t) => Math.max(0, Math.min(100, ((t - t0) / (t1 - t0)) * 100));
  const months = [];
  for (let d = new Date(t0); d.getTime() < t1; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) months.push(d);
  const step = months.length > 18 ? 3 : 1;
  const heads = months
    .filter((_, i) => i % step === 0)
    .map((d, i) => `<span style="left:${x(d.getTime()).toFixed(2)}%">${d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' })}${i === 0 || d.getUTCMonth() === 0 ? ` ${d.getUTCFullYear()}` : ''}</span>`)
    .join('');
  const grid = months.map((d) => `<i style="left:${x(d.getTime()).toFixed(2)}%"></i>`).join('');
  const rows = roadmap.repositories
    .map((r) => {
      const own = shown.filter((m) => m.repository === r.name);
      if (!own.length) return '';
      // Overlapping milestones of one repository go into separate lanes.
      const lanes = [];
      for (const m of own) {
        const from = x(Date.parse(m.start));
        const to = x(Date.parse(m.dueOn));
        const box = { m, from: Math.min(from, to - 1.2), to };
        const lane = lanes.find((l) => l[l.length - 1].to <= box.from + 0.4);
        if (lane) lane.push(box);
        else lanes.push([box]);
      }
      return `<div class="tl-row"><div class="tl-label">${repoLink(r.name)}</div><div class="tl-lanes">${lanes
        .map(
          (lane) =>
            `<div class="tl-lane">${lane
              .map(({ m, from, to }) => {
                const text = `${m.title}: ${STATUS[m.status]}, ${pct(m.progress)} done, due ${fmtDate(m.dueOn)}`;
                return `<a class="tl-bar tl-${m.status}${m.risk && m.status === 'upcoming' ? ' tl-risk' : ''}" href="${url(milestonePath(m))}" style="left:${from.toFixed(2)}%;width:${(to - from).toFixed(2)}%" title="${esc(text)}" aria-label="${esc(text)}"><span class="tl-fill" style="width:${((m.progress ?? 0) * 100).toFixed(1)}%"></span><span class="tl-text">${icon(TONE[m.status][1])}<span>${esc(m.title)}</span></span></a>`;
              })
              .join('')}</div>`,
        )
        .join('')}</div></div>`;
    })
    .join('');
  return `<div class="timeline-wrap" tabindex="0" role="group" aria-label="Timeline of all milestones, scrolls sideways"><div class="timeline">
    <div class="tl-row tl-head"><div class="tl-label"></div><div class="tl-lanes">${heads}</div></div>
    <div class="tl-grid" aria-hidden="true">${grid}<b style="left:${x(now).toFixed(2)}%"><em>Today</em></b></div>
    ${rows}
  </div></div>`;
}

const legend = `<ul class="legend status-legend">${Object.keys(STATUS).map((s) => `<li>${statusBadge(s)}</li>`).join('')}</ul>`;

// ------------------------------------------------------------ dependencies
const issueRef = (x) => `<a href="${esc(x.url)}" title="${esc(x.title)}">${esc(x.repository)}#${x.number}</a>`;

function dependencyRows(milestones, { onlyCross = false } = {}) {
  return milestones.flatMap((m) =>
    m.dependencies
      .filter((d) => !onlyCross || d.crossRepository)
      .map((d) => {
        const b = d.milestone;
        const conflict = d.open && (!b || !b.dueOn || (m.dueOn && b.dueOn.slice(0, 10) > m.dueOn.slice(0, 10)) || b.status === 'behind');
        const state = !d.open ? statusBadge('completed') : conflict ? '<span class="badge badge-warning">' + icon('warn') + 'In danger</span>' : b.status === 'at-risk' ? statusBadge('at-risk') : `<span class="badge badge-neutral">${icon('clock')}Waiting</span>`;
        return { sort: b?.dueOn ?? '', html: `<tr><td>${b ? `${milestoneLink(b)}<div class="faint small">${esc(b.repository)} · due ${b.dueOn ? fmtDate(b.dueOn) : 'without date'}</div>` : '<span class="muted">In no milestone</span>'}</td>
          <td>${milestoneLink(m)}<div class="faint small">${esc(m.repository)} · due ${m.dueOn ? fmtDate(m.dueOn) : 'without date'}</div></td>
          <td>${state}</td>
          <td class="small">${d.links.map((l) => `<div>${issueRef(l.blocker)} blocks ${issueRef(l.issue)}${l.blocker.state === 'closed' ? ' <span class="faint">(done)</span>' : ''}</div>`).join('')}</td></tr>` };
      }),
  ).sort((a, b) => a.sort.localeCompare(b.sort)).map((r) => r.html);
}

const dependencyTable = (rows) => table('dependencies', '<th>First</th><th>Then</th><th>State</th><th>Issues</th>', rows.join(''));

// ------------------------------------------------------------ pace
function paceChart(weekly, label) {
  const point = (k) => weekly.map((w) => ({ x: w.start, y: w[k] }));
  return lineChart({ series: [{ name: 'Issues completed', slot: 1, points: point('closed') }, { name: 'Issues opened', slot: 2, points: point('opened') }], format: (v) => String(Math.round(v)), height: 200, label });
}

const paceNote = (v) =>
  v.weeks ? `${oneDecimal(v.pointsPerWeek)} points and ${oneDecimal(v.issuesPerWeek)} issues per week over the last ${plural(v.weeks, 'full week')}; ${oneDecimal(v.recentPointsPerWeek)} points in the last ${Math.min(4, v.weeks)}.` : 'No full week of history yet.';

function burnup(history) {
  if (history.runs.length < 2) return '';
  return panel({
    title: 'Scope and completed work',
    sub: 'Recorded weekly. A rising scope line means work was added to the plan.',
    body: lineChart({
      series: [
        { name: 'Completed points', slot: 1, points: history.runs.map((r) => ({ x: r.recordedAt, y: r.points.done })) },
        { name: 'Planned points', slot: 2, points: history.runs.map((r) => ({ x: r.recordedAt, y: r.points.total })) },
      ],
      format: (v) => fmtInt(Math.round(v)),
      height: 200,
      label: 'Planned and completed effort points per recorded week',
    }),
  });
}

// ------------------------------------------------------------ pages
/** One sentence that puts the overall status into words. */
export function headline(overall) {
  const active = overall.count['on-track'] + overall.count['at-risk'] + overall.count.behind + overall.count.insufficient;
  if (!active) return 'No milestone is being worked on.';
  const parts = [
    overall.count['on-track'] && `${overall.count['on-track']} on track`,
    overall.count['at-risk'] && `${overall.count['at-risk']} at risk`,
    overall.count.behind && `${overall.count.behind} behind schedule`,
    overall.count.insufficient && `${overall.count.insufficient} without enough data`,
  ].filter(Boolean);
  return `${plural(active, 'active milestone')}: ${parts.join(', ')}.`;
}

const rules = () => panel({
  title: 'How the status is determined',
  id: 'rules',
  body: `<div class="prose small rules">
    <dl class="status-rules">
      <div><dt>${statusBadge('on-track')}</dt><dd>The remaining work fits before the due date, also with slower weeks (85% of the simulated outcomes).</dd></div>
      <div><dt>${statusBadge('at-risk')}</dt><dd>It only fits at the usual pace or without the low-priority issues, it waits for something that is late, planned for later or not planned at all, or much of the time has passed with little done.</dd></div>
      <div><dt>${statusBadge('behind')}</dt><dd>The due date has passed with open issues, or the work that is not low priority will probably not fit.</dd></div>
      <div><dt>${statusBadge('completed')}</dt><dd>The milestone is closed, or all of its issues are done.</dd></div>
      <div><dt>${statusBadge('upcoming')}</dt><dd>The milestone before it is not due yet and none of its issues is done. Known risks are shown already.</dd></div>
      <div><dt>${statusBadge('insufficient')}</dt><dd>Fewer than ${RULES.minCompleted} completed issues or ${RULES.minWeeks} full weeks of history in the repository, or no due date.</dd></div>
    </dl>
    <p><strong>Effort</strong> comes from the difficulty label: easy ${RULES.effort.easy}, medium ${RULES.effort.medium}, hard ${RULES.effort.hard} points; ${RULES.defaultEffort} without a label. Issues closed as not planned or duplicate count neither as work nor as progress.</p>
    <p><strong>Forecast:</strong> the points completed in each of the last ${RULES.windowWeeks} weeks are drawn at random ${fmtInt(RULES.trials)} times. The first date is reached in half of the runs, the second in 85%. Half of the pace is reserved for issues that arrive unplanned. A milestone starts when the one before it is due, and ends no earlier than the milestones it waits for.</p>
    <p><strong>Source:</strong> milestones, labels, assignments and “blocked by” relations on GitHub. To change something here, change it there.</p>
  </div>`,
});

const age = (roadmap, status) =>
  status?.status === 'failed'
    ? `<div class="callout callout-critical">${icon('fail')}<div><strong>GitHub could not be read in the latest run.</strong> This page shows the state of ${fmtDate(roadmap.collectedAt, true)}. ${esc(status.reason || '')}</div></div>`
    : '';

function indexPage(roadmap, history, status) {
  const o = roadmap.overall;
  const by = (s) => roadmap.milestones.filter((m) => s.includes(m.status)).sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999'));
  const active = by(['behind', 'at-risk', 'on-track', 'insufficient']);
  const upcoming = by(['upcoming']);
  const completed = by(['completed']).sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''));
  const risky = [...active, ...upcoming].filter((m) => m.risk);
  const cross = dependencyRows(roadmap.milestones, { onlyCross: true });
  const repositories = roadmap.repositories
    .map(
      (r) => `<tr>
      <td>${repoLink(r.name)}${r.next ? `<div class="faint small">Next: ${esc(r.next.title)}</div>` : ''}</td>
      <td>${statusBadge(r.status)}</td>
      <td class="progress-cell">${progressBar(r.progress, r.status, r.name)}<span class="small muted">${pct(r.progress)} · ${fmtInt(r.points.done)} of ${plural(r.points.total, 'point')}</span></td>
      <td class="num">${fmtInt(r.openIssues)}</td>
      <td class="num">${fmtInt(r.completedIssues)}</td>
      <td class="num${r.overdueIssues ? ' late' : ''}">${fmtInt(r.overdueIssues)}</td>
      <td class="num">${r.velocity.weeks ? oneDecimal(r.velocity.pointsPerWeek) : '—'}</td>
      <td class="spark-cell">${sparkline(r.weekly.slice(-RULES.windowWeeks).map((w) => w.points))}</td>
    </tr>`,
    )
    .join('');
  return `${pageHeader({
    eyebrow: 'Avenx.js ecosystem',
    title: 'Roadmap',
    lede: 'Planned releases of all repositories, how far they are, and whether they will be done in time.',
    meta: `${statusBadge(o.status)}<span>${esc(headline(o))}</span><span>Read from GitHub ${fmtDate(roadmap.collectedAt, true)}</span>`,
  })}
  ${age(roadmap, status)}
  <div class="stats">
    ${statTile({ label: 'Roadmap progress', value: pct(o.progress), sub: `${fmtInt(o.points.done)} of ${plural(o.points.total, 'point')}` })}
    ${statTile({ label: 'Next deadline', value: o.next ? esc(remaining(o.next)) : '—', sub: o.next ? `<a href="${url(milestonePath(o.next))}">${esc(o.next.title)}</a>` : 'nothing planned' })}
    ${statTile({ label: 'Open issues', value: fmtInt(o.openIssues), sub: o.unplanned ? `${fmtInt(o.unplanned)} without a milestone` : 'all in a milestone' })}
    ${statTile({ label: 'Completed issues', value: fmtInt(o.completedIssues), sub: `${fmtInt(o.plannedDone)} in planned milestones` })}
    ${statTile({ label: 'Overdue issues', value: fmtInt(o.overdueIssues), sub: o.overdueIssues ? 'in milestones past their date' : 'none' })}
  </div>
  ${risky.length ? panel({ title: 'Needs attention', body: `<ul class="attention">${risky.map((m) => `<li><div>${milestoneLink(m)} <span class="faint small">${esc(m.repository)} · due ${fmtDate(m.dueOn)}</span> ${statusBadge(m.status)}</div>${reasonList(m, true)}</li>`).join('')}</ul>` }) : ''}
  ${panel({ title: 'Timeline', sub: 'A bar runs from the planned start to the due date; its filled part is the work done.', body: `${timeline(roadmap)}${legend}` })}
  ${panel({ title: 'Repositories', flush: true, body: table('repositories', '<th>Repository</th><th>Status</th><th>Roadmap progress</th><th class="num">Open</th><th class="num">Completed</th><th class="num">Overdue</th><th class="num">Points / week</th><th>Last 12 weeks</th>', repositories) })}
  ${panel({ title: 'Active milestones', flush: true, body: active.length ? milestoneTable(active) : empty('No milestone is being worked on.') })}
  ${panel({ title: 'Upcoming milestones', flush: true, body: upcoming.length ? milestoneTable(upcoming) : empty('No further milestone is planned.') })}
  ${panel({ title: 'Completed milestones', flush: true, body: completed.length ? milestoneTable(completed, { finished: true }) : empty('No milestone has been completed yet.') })}
  ${panel({ title: 'Dependencies between repositories', sub: 'From the “blocked by” relations of the issues.', flush: true, body: cross.length ? dependencyTable(cross) : empty('No milestone waits for another repository.') })}
  ${panel({ title: 'Development pace', sub: `All repositories: ${paceNote(o.velocity)}`, body: paceChart(o.weekly, 'Issues opened and completed per week in all repositories') })}
  ${burnup(history)}
  ${rules()}`;
}

/** Titles and descriptions use backticks for code; other Markdown is left as text. */
const withCode = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');

const LEVEL_ORDER = { high: 0, medium: 1, low: 2 };
function issueTable(issues) {
  const list = [...issues].sort((a, b) => (a.state === b.state ? 0 : a.state === 'open' ? -1 : 1) || (LEVEL_ORDER[a.priority] ?? 3) - (LEVEL_ORDER[b.priority] ?? 3) || a.number - b.number);
  return table(
    'issues compact',
    '<th>Issue</th><th>State</th><th>Priority</th><th class="num">Points</th><th>Waits for</th>',
    list
      .map((x) => {
        const waits = x.state === 'open' ? x.blockedBy.filter((b) => b.state === 'open') : [];
        return `<tr><td><a href="${esc(x.url)}">#${x.number}</a> ${withCode(x.title)}</td><td class="nowrap">${x.state === 'open' ? (x.assigned ? 'Assigned' : 'Open') : 'Done'}</td><td>${esc(x.priority ?? '—')}</td><td class="num">${fmtInt(x.points)}${x.difficulty ? '' : ' <span class="faint" title="No difficulty label; counted as medium">?</span>'}</td><td class="small">${waits.map(issueRef).join(', ') || '—'}</td></tr>`;
      })
      .join(''),
  );
}

/** Milestone descriptions are plain text with blank lines between paragraphs. */
const paragraphs = (text) => text.split(/\n\s*\n/).filter((p) => p.trim()).map((p) => `<p>${withCode(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

function milestoneSection(m, open) {
  const facts = [
    ['Due', dueText(m)],
    m.status === 'completed' ? ['Completed', m.closedAt ? fmtDate(m.closedAt) : 'not closed yet'] : ['Time left', esc(remaining(m))],
    ...(m.status === 'completed' ? [] : [['Forecast', forecastText(m)]]),
    ['Issues', `${fmtInt(m.open)} open, ${fmtInt(m.done)} done`],
    ...(m.high ? [['High priority', `${fmtInt(m.high)} open`]] : []),
  ];
  return `<section class="panel milestone" id="milestone-${m.number}">
    <header class="panel-head"><div><h2><a href="${esc(m.url)}">${esc(m.title)}</a></h2></div>${statusBadge(m.status)}</header>
    <div class="panel-body">
      <div class="ms-progress">${progressBar(m.progress, m.status, m.title)}<span>${pct(m.progress)}</span><span class="muted small">${fmtInt(m.points.done)} of ${plural(m.points.total, 'point')}</span></div>
      <dl class="ms-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
      ${reasonList(m)}
      ${m.description ? `<div class="prose small ms-text">${paragraphs(m.description)}</div>` : ''}
      ${m.issues.length ? `<details class="ms-issues"${open ? ' open' : ''}><summary>${plural(m.issues.length, 'issue')}</summary>${issueTable(m.issues)}</details>` : ''}
    </div>
  </section>`;
}

function repositoryPage(roadmap, r, status) {
  const own = roadmap.milestones.filter((m) => m.repository === r.name);
  const planned = own.filter((m) => m.status !== 'completed');
  const completed = own.filter((m) => m.status === 'completed');
  const before = dependencyRows(own);
  const after = dependencyRows(roadmap.milestones.filter((m) => m.repository !== r.name).map((m) => ({ ...m, dependencies: m.dependencies.filter((d) => d.milestone?.repository === r.name) })));
  return `<nav class="crumbs" aria-label="Breadcrumb"><a href="${url('roadmap/')}">Roadmap</a><span class="sep">/</span><span>${esc(r.name)}</span></nav>
  ${pageHeader({ title: esc(r.name), lede: esc(r.description || ''), meta: `${statusBadge(r.status)}<span>${esc(headline(r))}</span><a class="button button-quiet" href="${esc(r.url)}/milestones">Milestones on GitHub</a>` })}
  ${age(roadmap, status)}
  <ul class="chip-list repo-nav">${roadmap.repositories.map((x) => `<li><a href="${url(`roadmap/${x.name}/`)}"${x.name === r.name ? ' aria-current="page"' : ''}>${esc(x.name)}</a></li>`).join('')}</ul>
  <div class="stats">
    ${statTile({ label: 'Roadmap progress', value: pct(r.progress), sub: `${fmtInt(r.points.done)} of ${plural(r.points.total, 'point')}` })}
    ${statTile({ label: 'Next deadline', value: r.next ? esc(remaining(r.next)) : '—', sub: r.next ? `<a href="#milestone-${r.next.number}">${esc(r.next.title)}</a>` : 'nothing planned' })}
    ${statTile({ label: 'Open issues', value: fmtInt(r.openIssues), sub: r.unplanned.length ? `${fmtInt(r.unplanned.length)} without a milestone` : 'all in a milestone' })}
    ${statTile({ label: 'Completed issues', value: fmtInt(r.completedIssues) })}
    ${statTile({ label: 'Overdue issues', value: fmtInt(r.overdueIssues) })}
  </div>
  ${planned.length ? planned.map((m) => milestoneSection(m, !['upcoming'].includes(m.status))).join('') : panel({ body: empty('No milestone is planned.') })}
  ${r.unplanned.length ? panel({ title: 'Open issues without a milestone', sub: 'They are not part of any forecast.', flush: true, body: issueTable(r.unplanned) }) : ''}
  ${before.length ? panel({ title: 'Waits for', flush: true, body: dependencyTable(before) }) : ''}
  ${after.length ? panel({ title: 'Needed by other repositories', flush: true, body: dependencyTable(after) }) : ''}
  ${panel({ title: 'Development pace', sub: paceNote(r.velocity), body: r.completedIssues || r.openIssues ? paceChart(r.weekly, `Issues opened and completed per week in ${r.name}`) : empty('No issues yet.') })}
  ${completed.length ? `<h2 class="section-title">Completed</h2>${completed.map((m) => milestoneSection(m, false)).join('')}` : ''}`;
}

export function roadmapPages({ roadmap, history, status, repositories }) {
  if (!roadmap) {
    const body = (title) => `${pageHeader({ eyebrow: 'Avenx.js ecosystem', title })}${empty('The roadmap is read from GitHub and was not collected in this build. Run <code>npm run collect:roadmap</code>.')}`;
    return [{ path: 'roadmap/', title: 'Roadmap', body: body('Roadmap') }, ...repositories.map((r) => ({ path: `roadmap/${r}/`, title: `${r} roadmap`, body: body(esc(r)) }))];
  }
  return [
    { path: 'roadmap/', title: 'Roadmap', body: indexPage(roadmap, history, status) },
    ...roadmap.repositories.map((r) => ({ path: `roadmap/${r.name}/`, title: `${r.name} roadmap`, body: repositoryPage(roadmap, r, status) })),
  ];
}

/** The roadmap card on the overview page. */
export function roadmapCard(roadmap) {
  if (!roadmap) return { status: null, lines: '<p class="muted">The roadmap was not collected in this build.</p>' };
  const o = roadmap.overall;
  return {
    status: statusBadge(o.status),
    lines: `<div class="area-figure">${pct(o.progress)}<span>of the planned work done</span></div>
      <dl class="kv kv-tight"><div><dt>Active milestones</dt><dd>${fmtInt(o.count['on-track'] + o.count['at-risk'] + o.count.behind + o.count.insufficient)}</dd></div><div><dt>At risk or behind</dt><dd>${fmtInt(o.count['at-risk'] + o.count.behind)}</dd></div><div><dt>Next deadline</dt><dd>${o.next ? fmtDate(o.next.dueOn) : '—'}</dd></div></dl>`,
  };
}
