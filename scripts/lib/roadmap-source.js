/**
 * Reads milestones, issues, labels and issue dependencies from GitHub and
 * reduces them to the shape scripts/lib/roadmap-model.js works on.
 *
 * GitHub is the only source: nothing about the plan is stored here except the
 * list of repositories. All of them are public, so the workflow's default
 * GITHUB_TOKEN can read them.
 */
export const OWNER = 'Avenx-JS';
export const REPOSITORIES = ['avenx-js', 'language-server', 'vscode-extension', 'community', 'dev-dashboard', 'blog'];

const ISSUE_FIELDS = `number title url state stateReason createdAt closedAt
  milestone { number }
  labels(first: 30) { nodes { name } }
  assignees(first: 1) { totalCount }
  blockedBy(first: 50) { nodes { number title url state repository { name owner { login } } } }`;

const REPOSITORY_QUERY = `query ($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    url
    description
    milestones(first: 100, orderBy: { field: DUE_DATE, direction: ASC }) {
      pageInfo { hasNextPage }
      nodes { number title description url state dueOn createdAt closedAt }
    }
  }
}`;
const ISSUES_QUERY = `query ($owner: String!, $name: String!, $after: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $after, orderBy: { field: CREATED_AT, direction: ASC }) {
      pageInfo { hasNextPage endCursor }
      nodes { ${ISSUE_FIELDS} }
    }
  }
}`;

/** A `query(text, variables)` function for the GraphQL API; retries transient failures. */
export function githubClient(token, { fetchImpl = fetch, retries = 3, delayMs = 2000 } = {}) {
  return async function query(text, variables) {
    for (let attempt = 1; ; attempt++) {
      let error;
      let retry = true;
      try {
        const res = await fetchImpl('https://api.github.com/graphql', {
          method: 'POST',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'avenx-dev-dashboard' },
          body: JSON.stringify({ query: text, variables }),
          signal: AbortSignal.timeout(60_000),
        });
        if (res.ok) {
          const json = await res.json();
          if (!json.errors?.length) return json.data;
          error = new Error(`GitHub: ${json.errors.map((e) => e.message).join('; ')}`);
        } else {
          error = new Error(`GitHub answered ${res.status}`);
          retry = res.status >= 500 || res.status === 403 || res.status === 429;
        }
      } catch (err) {
        error = err;
      }
      if (!retry || attempt > retries) throw error;
      await new Promise((r) => setTimeout(r, delayMs * attempt));
    }
  };
}

/** The issue as the model needs it; exported for tests. */
export function normalizeIssue(raw) {
  return {
    number: raw.number,
    title: raw.title,
    url: raw.url,
    state: raw.state === 'OPEN' ? 'open' : 'closed',
    // An issue closed as "not planned" or "duplicate" was never work done.
    completed: raw.state === 'CLOSED' && !['NOT_PLANNED', 'DUPLICATE'].includes(raw.stateReason),
    createdAt: raw.createdAt,
    closedAt: raw.closedAt,
    milestone: raw.milestone?.number ?? null,
    labels: raw.labels.nodes.map((l) => l.name),
    assigned: raw.assignees.totalCount > 0,
    blockedBy: raw.blockedBy.nodes.map((b) => ({
      repository: b.repository.name,
      owner: b.repository.owner.login,
      number: b.number,
      title: b.title,
      url: b.url,
      state: b.state === 'OPEN' ? 'open' : 'closed',
    })),
  };
}

export async function fetchRepository(query, name, owner = OWNER) {
  const { repository } = await query(REPOSITORY_QUERY, { owner, name });
  if (!repository) throw new Error(`${owner}/${name} not found`);
  if (repository.milestones.pageInfo.hasNextPage) throw new Error(`${owner}/${name} has more than 100 milestones`);
  const issues = [];
  let after = null;
  do {
    const page = (await query(ISSUES_QUERY, { owner, name, after })).repository.issues;
    issues.push(...page.nodes.map(normalizeIssue));
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);
  return {
    name,
    url: repository.url,
    description: repository.description,
    milestones: repository.milestones.nodes.map((m) => ({ ...m, state: m.state.toLowerCase() })),
    issues,
  };
}

/** All repositories at once; one failing repository fails the collection, so a partial roadmap is never shown. */
export async function fetchRoadmap(query, { repositories = REPOSITORIES, now = new Date() } = {}) {
  return {
    schemaVersion: 1,
    collectedAt: now.toISOString(),
    owner: OWNER,
    repositories: await Promise.all(repositories.map((name) => fetchRepository(query, name))),
  };
}
