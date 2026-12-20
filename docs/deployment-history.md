# Deployment history

When each production release happened and which commit it was built from. Newest first. See [deployment.md](deployment.md) for how to deploy and how to keep this file up to date.

Times are UTC. Deploy times come from the CloudFront invalidation that `iac/scripts/deploy.sh` creates at the end of every run, so each row is one run of the script.

**Confidence**
- **Recorded**: written down at deploy time.
- **Inferred**: matched afterwards by comparing the deploy time with commit times. The deployed code is the commit that was checked out when the script ran, so an inferred commit is the best match, not proof.

| # | Deployed (UTC) | Commit | Confidence | What it shipped |
| --- | --- | --- | --- | --- |
| 6 | 2026-12-20 11:59 | `d04c034` (PR #33, `adwait/logo-routes-to-home`) | Recorded | PRs #28 to #33: deployment docs, Admin tab and player stamina, admin-tuned team suggestions (skill, position, stamina, form, cohesion), super admin controls who can see what, Me page redesign, RRFC logo goes to Home. Lambda code update only: no infrastructure or table changes (Terraform: 0 added, 1 changed, 0 destroyed). |
| 5 | 2026-12-19 18:17 | `d4eff5a` (PR #27, `omkar/ui-polish`) | Recorded | Everything merged after the previous release: PRs #17 and #21 to #27. Player ratings and admin Tasks, stats column picker, Teammates & rivals stats, shareable lineup image, all admins rate players, half games, shrinking bottom bar, UI polish. New `tasks` DynamoDB table, with the Lambda IAM policy updated for it. |
| 4 | 2026-12-15 18:16 | `e3f8898` (PR #16, `plain-logo-background`) | Inferred. Commit made about 2 minutes before the deploy. | Everything merged up to PR #16: WhatsApp share, positions and team picker, directory (turfs and medical), club fixtures, `CLAUDE.md`, hardening and plain logo background. Added the `directory`, `motm` and `settings` tables. |
| 3 | 2026-11-07 18:48 | `7865bea` "Allow games with uneven teams" | Inferred. Commit made about 1 minute before the deploy. | Games can have uneven teams. |
| 2 | 2026-11-06 18:13 | `23c8f75` "Add AWS deployment ..." | Inferred. Commit made about 4 minutes before the deploy. | First committed version of the AWS setup (Terraform for Lambda, API Gateway, DynamoDB, S3 + CloudFront) and superadmin user deletion. |
| 1 | 2026-11-06 17:57 | Not known | Not known | Earliest run of the script, about 12 minutes **before** `23c8f75` was committed. It was probably built from uncommitted work on top of `087a19c` while the Terraform was being written. No commit matches it. |

## Notes

- Rows 1 to 4 come from CloudFront invalidation timestamps and git history; the deploys themselves were not logged. Row 4's contents are summarised from the first-parent merge history between row 3 and row 4. Check `git log --first-parent <previous-commit>..<commit>` for the exact list.
- To see what a release contained: `git log --first-parent --format='%h %s' <previous-commit>..<commit>`.
- The deploy script has no step that records the commit, so add a row here after every deploy (commit it with `git rev-parse --short HEAD`). Deploy from a clean checkout of a commit on `main`; if the working tree had uncommitted changes, say so in the last column.
