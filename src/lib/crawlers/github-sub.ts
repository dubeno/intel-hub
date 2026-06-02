import "server-only";

import { Type } from "@sinclair/typebox";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import type { CrawlItem } from "./types";

const GITHUB_API = "https://api.github.com";
const UA = "intel-hub/1.0";

interface GhPullRequest {
  number: number;
  title: string;
  html_url: string;
  body: string | null;
  state: string;
  user: { login: string } | null;
  labels: Array<{ name: string }>;
  created_at: string;
  updated_at: string;
}

interface GhIssue {
  number: number;
  title: string;
  html_url: string;
  body: string | null;
  state: string;
  user: { login: string } | null;
  labels: Array<{ name: string }>;
  pull_request?: unknown;
  created_at: string;
  updated_at: string;
}

async function ghFetch<T>(path: string): Promise<T | null> {
  const res = await fetch(`${GITHUB_API}${path}`, {
    headers: { "Accept": "application/vnd.github+json", "User-Agent": UA },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  return res.json() as Promise<T>;
}

async function fetchPRs(repo: string, limit: number): Promise<CrawlItem[]> {
  const prs = await ghFetch<GhPullRequest[]>(
    `/repos/${repo}/pulls?state=all&sort=updated&per_page=${limit}`,
  );
  if (!prs) return [];
  return prs.map((pr) => {
    const labels = pr.labels.map((l) => l.name).join(", ");
    const body = (pr.body ?? "").replace(/<[^>]+>/g, "").replace(/\r?\n/g, " ").trim();
    return {
      title: `PR #${pr.number}: ${pr.title}`,
      url: pr.html_url,
      text: `[${pr.state}] ${labels ? labels + " — " : ""}${body.slice(0, 200)}`,
    };
  });
}

async function fetchIssues(repo: string, limit: number): Promise<CrawlItem[]> {
  const issues = await ghFetch<GhIssue[]>(
    `/repos/${repo}/issues?state=all&sort=updated&per_page=${limit}`,
  );
  if (!issues) return [];
  return issues
    .filter((i) => !i.pull_request)
    .map((issue) => {
      const labels = issue.labels.map((l) => l.name).join(", ");
      const body = (issue.body ?? "").replace(/<[^>]+>/g, "").replace(/\r?\n/g, " ").trim();
      return {
        title: `Issue #${issue.number}: ${issue.title}`,
        url: issue.html_url,
        text: `[${issue.state}] ${labels ? labels + " — " : ""}${body.slice(0, 200)}`,
      };
    });
}

const schema = Type.Object({
  repos: Type.Optional(Type.Array(Type.String({ description: "owner/repo 格式" }), { description: "GitHub 仓库列表" })),
  limit: Type.Optional(Type.Number({ description: "每个仓库返回条数，默认 5" })),
});

export function createGithubTool(defaultRepos?: string[], limit = 5): AgentTool<typeof schema> {
  return {
    name: "github",
    label: "GitHub 项目",
    description: "抓取 GitHub 项目最新 PR 和 Issue",
    parameters: schema,
    execute: async (_id, params) => {
      const repos = (params as any).repos as string[] | undefined ?? defaultRepos ?? [];
      const n = ((params as any).limit as number) ?? limit;
      if (repos.length === 0) {
        return {
          content: [{ type: "text" as const, text: "未指定 GitHub 仓库，请在 sources 中配置 repos" }],
          details: [],
        };
      }

      const results = await Promise.allSettled(
        repos.map((repo) => Promise.all([fetchPRs(repo, n), fetchIssues(repo, n)]).then(([p, i]) => [...p, ...i])),
      );
      const items = results
        .filter((r): r is PromiseFulfilledResult<CrawlItem[]> => r.status === "fulfilled")
        .flatMap((r) => r.value);

      return {
        content: [{ type: "text" as const, text: `获取 ${repos.join("、")} 共 ${items.length} 条 PR/Issue` }],
        details: items,
      };
    },
  };
}
