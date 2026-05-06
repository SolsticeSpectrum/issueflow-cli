#!/usr/bin/env node
import { Octokit } from "@octokit/rest";
import { Command } from "commander";
import { loadConfig } from "./config";

type ParsedRepo = {
  owner: string;
  repo: string;
};

type SupportedToken = "USDC";
type SupportedNetwork = "testnet" | "mainnet";

type BountyRequest = {
  repository: string;
  issueNumber: number;
  issueTitle: string;
  amount: number;
  token: SupportedToken;
  network: SupportedNetwork;
  chain: "stellar";
  status: "dry-run" | "pending-contract-integration";
};

type GitHubIssue = Awaited<ReturnType<Octokit["rest"]["issues"]["listForRepo"]>>["data"][number];

const config = loadConfig();

function createOctokit(): Octokit {
  const token = config.githubToken || process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  return new Octokit(token ? { auth: token } : {});
}

function parseRepo(value: string): ParsedRepo {
  const match = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(value.trim());
  if (!match) throw new Error("Repository must be in the form owner/repo.");
  return { owner: match[1], repo: match[2] };
}

function parseIssueNumber(value: string): number {
  const issueNumber = Number(value);
  if (!Number.isInteger(issueNumber) || issueNumber <= 0) {
    throw new Error("Issue number must be a positive integer.");
  }
  return issueNumber;
}

function parseAmount(value: string): number {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Amount must be a positive number.");
  }
  return amount;
}

function parseToken(value = "USDC"): SupportedToken {
  const normalized = value.trim().toUpperCase();
  if (normalized !== "USDC") {
    throw new Error(`Unsupported token: ${value}. Only USDC is supported in this MVP.`);
  }
  return normalized as SupportedToken;
}

function parseNetwork(value = "testnet"): SupportedNetwork {
  const normalized = value.trim().toLowerCase();
  if (normalized !== "testnet" && normalized !== "mainnet") {
    throw new Error(`Unsupported network: ${value}. Use testnet or mainnet.`);
  }
  return normalized as SupportedNetwork;
}

function createBountyRequest(input: {
  repository: string;
  issueNumber: number;
  issueTitle: string;
  amount: number;
  token: SupportedToken;
  network: SupportedNetwork;
  dryRun: boolean;
}): BountyRequest {
  return {
    repository: input.repository,
    issueNumber: input.issueNumber,
    issueTitle: input.issueTitle,
    amount: input.amount,
    token: input.token,
    network: input.network,
    chain: "stellar",
    status: input.dryRun ? "dry-run" : "pending-contract-integration",
  };
}

function printSummary(request: BountyRequest): void {
  console.log("\nBounty request summary");
  console.log(`  Repository : ${request.repository}`);
  console.log(`  Issue      : #${request.issueNumber} - ${request.issueTitle}`);
  console.log(`  Amount     : ${request.amount} ${request.token}`);
  console.log(`  Network    : ${request.network}`);
  console.log(`  Chain      : ${request.chain}`);
}

async function submitBountyRequest(
  request: BountyRequest,
): Promise<{ message: string; payload: BountyRequest }> {
  return {
    message:
      "Contract submission is not wired up yet in this MVP. The command validated the issue and generated the bounty payload successfully.",
    payload: request,
  };
}

function labelName(label: GitHubIssue["labels"][number]): string {
  return typeof label === "string" ? label : label.name ?? "";
}

function extractBountyAmount(issue: GitHubIssue): string {
  const labelText = issue.labels.map(labelName).join(" ");
  const searchable = `${labelText}\n${issue.title}\n${issue.body ?? ""}`;
  const patterns = [
    /\bbounty[:\s-]*\$?\s*(\d+(?:\.\d+)?)\s*([A-Z]{2,6})?\b/i,
    /\b(?:price|reward)[:\s-]*\$?\s*(\d+(?:\.\d+)?)\s*([A-Z]{2,6})?\b/i,
    /\$\s*(\d+(?:\.\d+)?)\b/i,
    /\b(\d+(?:\.\d+)?)\s*(USDC|USDT|USD|EUR|ETH|SOL|RTC)\b/i,
  ];

  for (const pattern of patterns) {
    const match = searchable.match(pattern);
    if (match) {
      const currency = match[2]?.toUpperCase() ?? (match[0].includes("$") ? "USD" : "");
      return `${match[1]}${currency ? ` ${currency}` : ""}`;
    }
  }

  return "-";
}

function printIssuesTable(issues: GitHubIssue[]): void {
  const rows = issues.map((issue) => ({
    issue: `#${issue.number}`,
    bounty: extractBountyAmount(issue),
    title: issue.title.replace(/\s+/g, " ").trim(),
  }));

  const issueWidth = Math.max("Issue".length, ...rows.map((row) => row.issue.length));
  const bountyWidth = Math.max("Bounty".length, ...rows.map((row) => row.bounty.length));

  console.log(`${"Issue".padEnd(issueWidth)}  ${"Bounty".padEnd(bountyWidth)}  Title`);
  console.log(`${"-".repeat(issueWidth)}  ${"-".repeat(bountyWidth)}  ${"-".repeat(40)}`);
  for (const row of rows) {
    console.log(`${row.issue.padEnd(issueWidth)}  ${row.bounty.padEnd(bountyWidth)}  ${row.title}`);
  }
}

async function listOpenIssues(repository: string, limit: number): Promise<GitHubIssue[]> {
  const { owner, repo } = parseRepo(repository);
  const octokit = createOctokit();
  const issues = await octokit.paginate(octokit.rest.issues.listForRepo, {
    owner,
    repo,
    state: "open",
    per_page: 100,
  });

  return issues.filter((issue) => !issue.pull_request).slice(0, limit);
}

const program = new Command();

program
  .name("issueflow")
  .description("CLI tool for GitHub issue management with Web3 bounties")
  .version("1.0.0");

program
  .command("list")
  .description("List open issues in a repository with detected bounty amounts")
  .argument("[repository]", "GitHub repository in owner/repo form")
  .option("-l, --limit <number>", "maximum number of issues to show", "50")
  .action(async (repository: string | undefined, options: { limit: string }) => {
    try {
      const repo = repository ?? config.defaultRepo;
      if (!repo) throw new Error("Repository is required. Pass owner/repo or set defaultRepo in .issueflow.");
      const limit = Number(options.limit);
      if (!Number.isInteger(limit) || limit <= 0) throw new Error("Limit must be a positive integer.");

      const issues = await listOpenIssues(repo, limit);
      if (issues.length === 0) {
        console.log(`No open issues found for ${repo}.`);
        return;
      }
      printIssuesTable(issues);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  });

program
  .command("bounty")
  .description("Validate a GitHub issue and prepare a bounty request payload")
  .argument("<repository>", "GitHub repository in owner/repo form")
  .argument("<issue>", "GitHub issue number")
  .argument("<amount>", "bounty amount")
  .option("--token <token>", "token symbol", "USDC")
  .option("--network <network>", "stellar network", "testnet")
  .option("--dry-run", "validate and print the request without submitting", false)
  .action(
    async (
      repository: string,
      issue: string,
      amount: string,
      options: { token: string; network: string; dryRun: boolean },
    ) => {
      try {
        const parsedRepo = parseRepo(repository);
        const issueNumber = parseIssueNumber(issue);
        const parsedAmount = parseAmount(amount);
        const token = parseToken(options.token);
        const network = parseNetwork(options.network);
        const octokit = createOctokit();
        const { data } = await octokit.rest.issues.get({
          owner: parsedRepo.owner,
          repo: parsedRepo.repo,
          issue_number: issueNumber,
        });

        const request = createBountyRequest({
          repository,
          issueNumber,
          issueTitle: data.title,
          amount: parsedAmount,
          token,
          network,
          dryRun: options.dryRun,
        });
        printSummary(request);
        const result = await submitBountyRequest(request);
        console.log(`\n${result.message}`);
      } catch (error) {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 1;
      }
    },
  );

program.parseAsync(process.argv);
