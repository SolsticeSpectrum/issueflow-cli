# issueflow-cli

CLI tool for GitHub issue management with Web3 bounties.

## Commands

List open issues and detect bounty amounts from issue labels, titles, or bodies:

```bash
issueflow list owner/repo
issueflow list owner/repo --limit 25
```

Prepare a bounty request payload for a GitHub issue:

```bash
issueflow bounty owner/repo 123 25 --token USDC --network testnet --dry-run
```

Set `GITHUB_TOKEN` or `GH_TOKEN` for authenticated GitHub API requests. You can also create a local `.issueflow` file with:

```json
{
  "githubToken": "ghp_...",
  "defaultRepo": "owner/repo"
}
```
