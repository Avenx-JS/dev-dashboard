# Roadmap and progress tracking

The [roadmap page](https://dev.avenx-js.com/roadmap/) shows whether the development of all six repositories is on schedule. This document explains the plan behind it, how to maintain it, and how the status is calculated.

GitHub is the only source. The dashboard stores nothing about the plan except weekly snapshots for the history.

## 1. The plan

Set up on 2026-12-23 from the state of the repositories. The tables are a record of that day; the current plan is on the roadmap page and on GitHub.

### Short term: Avenx.js 1.0 (January 2027)

| Due | Repository | Milestone | Issues |
| --- | --- | --- | --- |
| 2027-01-15 | avenx-js | [v1.0.0-rc.2 – Release candidate 2](https://github.com/Avenx-JS/avenx-js/milestone/1) | 10 |
| 2027-01-15 | dev-dashboard | [Roadmap & progress tracking](https://github.com/Avenx-JS/dev-dashboard/milestone/1) | 2 |
| 2027-01-22 | language-server | [v0.1.0 – First npm release](https://github.com/Avenx-JS/language-server/milestone/5) | 1 |
| 2027-01-29 | vscode-extension | [v0.2.0 – First Marketplace release](https://github.com/Avenx-JS/vscode-extension/milestone/1) | 2 |
| 2027-01-31 | avenx-js | [v1.0.0 – Stable release](https://github.com/Avenx-JS/avenx-js/milestone/2) | 3 |
| 2027-01-31 | blog | [Avenx.js 1.0 launch](https://github.com/Avenx-JS/blog/milestone/1) | 4 |
| 2027-01-31 | community | [Security & API hardening](https://github.com/Avenx-JS/community/milestone/1) | 12 |

### Medium term: 1.1, 1.2 and the community platform (February to June 2027)

| Due | Repository | Milestone | Issues |
| --- | --- | --- | --- |
| 2027-02-12 | language-server | [v0.2.0 – Avenx 1.0 support](https://github.com/Avenx-JS/language-server/milestone/6) | 1 |
| 2027-03-31 | avenx-js | [v1.1 – Forms, events & routing](https://github.com/Avenx-JS/avenx-js/milestone/3) | 11 |
| 2027-04-09 | blog | [Editor tooling & Avenx.js 1.1](https://github.com/Avenx-JS/blog/milestone/2) | 2 |
| 2027-04-16 | community | [Web client – Core features](https://github.com/Avenx-JS/community/milestone/2) | 6 |
| 2027-04-30 | dev-dashboard | [Ecosystem quality metrics](https://github.com/Avenx-JS/dev-dashboard/milestone/2) | 2 |
| 2027-04-30 | language-server | [v0.3.0 – Avenx 1.1 syntax](https://github.com/Avenx-JS/language-server/milestone/7) | 1 |
| 2027-05-14 | vscode-extension | [v0.4.0 – Avenx 1.1 syntax](https://github.com/Avenx-JS/vscode-extension/milestone/2) | 1 |
| 2027-05-28 | avenx-js | [v1.2 – Developer tooling & plugins](https://github.com/Avenx-JS/avenx-js/milestone/4) | 10 |
| 2027-06-30 | community | [Public beta](https://github.com/Avenx-JS/community/milestone/3) | 4 |

### Long term (July to December 2027)

| Due | Repository | Milestone | Issues |
| --- | --- | --- | --- |
| 2027-07-02 | blog | [Community platform launch](https://github.com/Avenx-JS/blog/milestone/3) | 1 |
| 2027-07-09 | vscode-extension | [v0.6.0 – Community sign-in in production](https://github.com/Avenx-JS/vscode-extension/milestone/3) | 1 |
| 2027-08-31 | avenx-js | [v1.3 – Rendering & architecture](https://github.com/Avenx-JS/avenx-js/milestone/5) | 5 |
| 2027-09-30 | dev-dashboard | [Forecast review](https://github.com/Avenx-JS/dev-dashboard/milestone/3) | 1 |
| 2027-09-30 | language-server | [v1.0.0 – Stable server](https://github.com/Avenx-JS/language-server/milestone/8) | 3 |
| 2027-10-29 | community | [v1.0 – Administration & scale](https://github.com/Avenx-JS/community/milestone/4) | 3 |
| 2027-10-29 | vscode-extension | [v1.0.0 – Stable extension](https://github.com/Avenx-JS/vscode-extension/milestone/4) | 1 |
| 2027-12-17 | avenx-js | [v2.0 – Direction](https://github.com/Avenx-JS/avenx-js/milestone/6) | 1 |
| 2027-12-17 | blog | [Hacktoberfest & 2027 in review](https://github.com/Avenx-JS/blog/milestone/4) | 2 |

### What the plan is based on

- **1.0.0 on January 31, 2027** is the only date that was already public ([blog, 2026-10-31](https://blog.avenx-js.com/avenx-v1-release-delayed)). Everything in January is arranged around it. All other dates are proposals.
- **The release order follows the packages.** The extension installs the server from npm, and the server bundles avenx-core. So rc.2 comes first, a week later the server, another week later the extension. The same order repeats for 1.1 (March, April, May) and 1.3 (August, September, October).
- **No features in 1.0.** The rc.1 announcement declared the feature set locked. The 24 open feature requests are planned for 1.1 to 1.3, and the two large refactorings for 1.3, away from the stable release.
- **Security before reach.** The findings of the audit of the community platform are due before the web client makes more of the API reachable, and before a public deployment.
- **Checked gaps became issues.** Each of the 46 new issues describes something found missing in the repositories, for example: the publish workflow would release a candidate as npm `latest`; server, extension and plugins are not published; the API tests of the community platform do not run in CI; the web client has no community pages.
- **Finished phases were closed.** M0 to M3 of the language server had no open issue left. Its first release, which M3 did not include, has its own milestone.

### Dependencies that decide the schedule

```
avenx-js rc.2 ──► avenx-js 1.0.0 ──► language-server 0.2 ──► language-server 0.3 ──► language-server 1.0 ──► extension 1.0
     │                  └──► blog: 1.0 launch                    ▲        │              ▲
     └──► language-server 0.1 ──► extension 0.2           avenx-js 1.1    └► ext. 0.4   avenx-js 1.3

community: security ──► web client ──► public beta ──► administration & scale
                                          ├──► extension 0.6 (sign-in)
                                          └──► blog: platform launch
```

## 2. Maintaining it

Everything is done on GitHub. The page follows within three hours, or at once with **Run workflow** and `roadmap_only`.

| To … | on GitHub |
| --- | --- |
| plan work | assign the issue to a milestone |
| state its effort | label `difficulty:easy`, `difficulty:medium` or `difficulty:hard` |
| state what can wait | label `priority:low`; `priority:high` for what is needed first |
| record that it waits for something | **Relationships → Mark as blocked by** in the issue, also across repositories |
| move a date | change the due date of the milestone; the page keeps showing the first recorded one |
| finish a milestone | close it |
| drop work | close the issue as *not planned*; it then counts neither as work nor as progress |

A repository is added in `REPOSITORIES` in `scripts/lib/roadmap-source.js`.

The effort labels of the issues that were open on 2026-12-23 are estimates from their descriptions. Correct them where you know better.

## 3. How the status is calculated

The rules are in `scripts/lib/roadmap-model.js`, with all limits in `RULES`.

**Effort.** Easy 1, medium 3, hard 8 points; medium without a label. The ratio follows the 413 labelled issues completed in avenx-js so far, whose median time to close was 0.7, 2.6 and 15.8 days.

**Start.** GitHub has no start date for milestones. A milestone starts when the one before it in the same repository is due, or earlier once one of its issues is done.

**Forecast.** The points completed in each of the last 12 weeks are drawn at random, 2,000 times, until the open work of each milestone is done, in the order of the due dates. The page shows the date reached in 50% and in 85% of the runs. Quiet weeks take part, so an irregular pace gives a wide range. The random numbers have a fixed seed: the same data gives the same dates.

- Half of the pace is reserved for work that is not planned yet, because new issues keep arriving. **This is an assumption**, to be checked in the milestone *Forecast review*.
- Work does not begin before the planned start, however fast the pace.
- A milestone ends no earlier than the milestones its open issues wait for. If one of those has no forecast, its due date is used.

**Status.** The first matching row applies.

| Status | When |
| --- | --- |
| Completed | Closed, or all issues done. |
| Insufficient Data | No due date. |
| Behind Schedule | The due date has passed with open issues. |
| Upcoming | Not started. Risks are shown already. |
| Behind Schedule | The work without `priority:low` does not fit in 50% of the runs. |
| At Risk | Fits only without the low-priority issues; or in 50% but not in 85% of the runs; or waits for a milestone that is behind, due later, undated, or for an issue in no milestone; or at least half of the time has passed and progress is more than 40 percentage points behind it. |
| Insufficient Data | Fewer than 5 issues completed or fewer than 4 full weeks of history in the repository. |
| On Track | Everything else. |

The page names the reason for every status. The status of a repository, and of the ecosystem, is the worst of its active milestones; it is *Insufficient Data* when most of them cannot be judged.

## 4. Known limits

- **Quick repositories look optimistic.** avenx-js completed about 115 points a week over the last 12 weeks, during contributor events such as Hacktoberfest and 24 Pull Requests. The forecast cannot know that January may be quieter; it notices as the weeks go by.
- **Effort is not throughput of people.** Tasks only a maintainer can do, such as creating npm tokens or deciding a policy, are not faster because contributors complete many issues.
- **The blog, the dashboard and the extension have no forecast yet.** Their work was not tracked in issues before, or only briefly. They are judged once enough issues are completed.
- **Pull requests are not counted.** Work without an issue is not visible here.
