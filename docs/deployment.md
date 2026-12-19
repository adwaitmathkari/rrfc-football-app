# Deployment guide

How to deploy RRFC Football to AWS: a first-time setup of a new environment, and the routine steps for shipping a release.

> **No secrets belong in this file or in git.** Credentials, JWT secrets, admin passwords, account IDs and Terraform state are never written here. Where a value is needed, this guide says where to get it.

## What gets deployed

| Piece | AWS service | Source |
| --- | --- | --- |
| Frontend (React + Vite) | S3 bucket behind CloudFront | `FE/` |
| API (Express 5, Node 22, arm64) | Lambda behind API Gateway (HTTP API) | `BE/node/` |
| Data | DynamoDB tables (pay per request) | `iac/dynamodb.tf` |
| JWT signing secrets | SSM Parameter Store (`SecureString`) | `iac/ssm.tf` |
| Logs | CloudWatch Logs (14 day retention) | `iac/lambda.tf` |

CloudFront serves the frontend from S3 and routes `/api/*` to API Gateway on the **same origin**. That is why there is no CORS in production (`CORS_ORIGIN` is empty) and why the frontend is built with an empty API URL.

Only the Node backend is deployed. `BE/java/` is for local use and is **not** part of a release. Any API change that exists only in Node leaves the Java backend behind, so note that gap in the PR.

## Prerequisites

- Node.js 22+ and npm
- Terraform 1.6 or newer
- AWS CLI v2
- AWS credentials for the target account, for example a named profile exported as `AWS_PROFILE`. The identity needs permission to manage Lambda, API Gateway, DynamoDB, IAM roles and policies, S3, CloudFront, SSM Parameter Store and CloudWatch Logs.
- The Terraform state file for an existing environment (see [State](#terraform-state)). Without it Terraform cannot update an existing deployment.

Check you are pointed at the right account before doing anything else:

```sh
export AWS_PROFILE=<your-profile>
aws sts get-caller-identity
```

Confirm the account shown is the one you intend to deploy to.

## Before every release

1. Be on an up-to-date `main`, with the PRs you want to ship merged:

   ```sh
   git checkout main && git pull
   git status            # should be clean apart from files you know about
   ```

2. Typecheck both sides. There is no test suite or linter, so this is the main gate:

   ```sh
   (cd BE/node && npm run typecheck)
   (cd FE && npm run typecheck)
   ```

3. If the release adds a DynamoDB table or index, make sure it is defined in **both** `BE/dynamodb/create-tables.sh` (local) and `iac/dynamodb.tf` (AWS), and that the table is listed in `local.tables` at the bottom of `iac/dynamodb.tf`. The Lambda IAM policy is built from that list, so a table missing from it will be created but the API will get access-denied errors on it.

4. Check what changed since the last release so you can write the release notes. The last released commit is the newest row in [deployment-history.md](deployment-history.md):

   ```sh
   git log --first-parent --format='%h %s' <last-released-commit>..HEAD
   ```

## Deploy

```sh
export AWS_PROFILE=<your-profile>
iac/scripts/deploy.sh
```

The script runs these steps in order:

1. **Build the Lambda bundle**: `npm ci && npm run build:lambda` in `BE/node` (output `dist-lambda/index.mjs`).
2. **Build the frontend**: `npm ci && npm run build` in `FE` with `VITE_BACKEND=node VITE_NODE_API_URL=""`.
3. **`terraform init` and `terraform apply`**. Read the plan, then type `yes`.
4. **Upload the frontend** to the S3 bucket. Hashed files under `assets/` are cached for a year; everything else, including `index.html`, is `no-cache`. Old asset files are deleted.
5. **Invalidate CloudFront** (`/*`) and print the app URL.

### Reading the plan

Before approving `terraform apply`, check the summary line ("Plan: X to add, Y to change, Z to destroy"):

- A normal code-only release changes the Lambda function only (`source_code_hash`).
- Adding a table shows as an add, plus an IAM policy change.
- **Stop and investigate any destroy or replace**, especially of a DynamoDB table, the S3 bucket or the CloudFront distribution. Data tables are not recreated from anywhere; losing one loses its data.

To preview without changing anything:

```sh
terraform -chdir=iac plan
```

### Frontend-only or backend-only releases

If only one side changed you can skip a build, but the full script is quick and safer. To do it by hand:

```sh
# Frontend only
(cd FE && npm ci && VITE_BACKEND=node VITE_NODE_API_URL="" npm run build)
BUCKET=$(terraform -chdir=iac output -raw web_bucket)
DIST=$(terraform -chdir=iac output -raw cloudfront_distribution_id)
aws s3 sync FE/dist/assets "s3://$BUCKET/assets" --delete --cache-control "public,max-age=31536000,immutable"
aws s3 sync FE/dist "s3://$BUCKET" --delete --exclude "assets/*" --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DIST" --paths "/*"

# Backend only: build the bundle, then apply
(cd BE/node && npm ci && npm run build:lambda)
terraform -chdir=iac apply
```

## After deploying: record it

Add a row to [deployment-history.md](deployment-history.md) with the date, the commit you deployed (`git rev-parse --short HEAD`) and what shipped, then commit that change. Deploy from a clean checkout of a commit that is on `main`, so the hash in the table is exactly what is live. If you deployed with uncommitted changes, say so in the notes column.

## After deploying: verify

```sh
APP=$(terraform -chdir=iac output -raw app_url)
curl -s -o /dev/null -w '%{http_code}\n' "$APP/"             # expect 200
curl -s -o /dev/null -w '%{http_code}\n' "$APP/api/health"   # expect 200
```

Then sign in with a real account and open the screens the release touched. CloudFront invalidation can take a minute or two, so do a hard refresh if you still see the old version.

If something looks wrong, tail the backend logs:

```sh
aws logs tail "/aws/lambda/$(terraform -chdir=iac output -raw lambda_function_name)" --follow
```

## First-time setup of a new environment

1. Configure AWS credentials for the target account and confirm with `aws sts get-caller-identity`.
2. Optionally change the defaults in `iac/variables.tf` (region, project, environment, Lambda memory, rate limits) with `-var` flags or a `terraform.tfvars` file. The project and environment names become the resource prefix, for example `<project>-<environment>-users`.
3. Run `iac/scripts/deploy.sh`. Terraform creates all tables, the Lambda and its role, API Gateway, the S3 bucket, the CloudFront distribution and the JWT secrets in SSM. CloudFront can take several minutes to finish.
4. Create the first superadmin in the new tables. Create `BE/.env.aws` (git-ignored) with:

   ```sh
   TABLE_PREFIX=<value of: terraform -chdir=iac output -raw table_prefix>
   AWS_REGION=<the region you deployed to>
   # No DYNAMODB_ENDPOINT, and no local AWS key variables: the seed script uses your real AWS credentials.
   JWT_ACCESS_SECRET=<any 32+ characters, not used by the seed script>
   JWT_REFRESH_SECRET=<any 32+ characters, not used by the seed script>
   ADMIN_NAME=<display name>
   ADMIN_EMAIL=<login email>
   ADMIN_PASSWORD=<choose a strong password>
   ADMIN_PHONE=<phone number>
   ```

   Run the seed script:

   ```sh
   cd BE/node
   ENV_FILE=../.env.aws npm run seed:admin
   ```

   Delete or keep `BE/.env.aws` somewhere private afterwards; never commit it. The seed script creates the superadmin, or promotes the user if the email already exists.
5. Open the `app_url` that the deploy printed and sign in.

## Secrets and configuration

- **JWT secrets** are generated by Terraform and stored in SSM Parameter Store as `SecureString` under `/<project>/<environment>/`. The Lambda reads them on cold start (`BE/node/src/lambda.ts`), so they are never in the bundle, the environment or git. Rotating them signs everyone out.
- **Lambda environment** is set in `iac/lambda.tf`: table prefix, secure cookies on, empty CORS origin, and the names of the SSM parameters.
- **Frontend configuration** is baked in at build time. The deploy script builds with `VITE_BACKEND=node` and an empty `VITE_NODE_API_URL`. Do not deploy a build made with a local `.env.local`'s API URL.
- **Passwords**: users cannot reset their own. The superadmin resets a password, which sets a temporary one and forces a change at next login. Phone OTP is not implemented.

## Terraform state

State is stored **locally** in `iac/terraform.tfstate` (git-ignored) and holds the generated JWT secrets in plain text, so treat it like a credential:

- Never commit it, paste it into chats or tickets, or email it.
- Back it up somewhere private and access-controlled. Losing it means Terraform no longer knows about the existing resources, and it will try to create them again.
- Only one person should run `apply` at a time, since there is no remote lock.
- Consider moving to a remote backend (S3 with encryption and DynamoDB locking) if more than one person will deploy.

## Rolling back

There are no versioned releases, so rolling back means redeploying an earlier commit:

```sh
git checkout <earlier-commit>
iac/scripts/deploy.sh
git checkout main
```

Database writes are not rolled back. If a release added a table, rolling back leaves the empty table in place, which is harmless. Be careful with releases that change how stored data is shaped.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| `NoCredentials` or access denied from the AWS CLI | `AWS_PROFILE` not exported, or the profile lacks permission. Run `aws sts get-caller-identity`. |
| Terraform wants to create resources that already exist | Wrong or missing state file. Do not apply; find the right state first. |
| Site shows the old version | CloudFront invalidation still running, or the browser cached it. Wait a minute and hard refresh. |
| API returns 500 on a new feature, logs show access denied on DynamoDB | New table missing from `local.tables` in `iac/dynamodb.tf`, so the Lambda role has no access. |
| API returns 500 on startup, logs mention missing config | The SSM parameters are missing or the Lambda role cannot read them. Check `iac/ssm.tf` was applied. |
| Users are logged out unexpectedly | JWT secrets were rotated or the SSM parameters were replaced. |
| 429 responses | API Gateway throttling (`api_rate_limit`, and a tighter `auth_rate_limit` for login and register) in `iac/variables.tf`. |

## Deployment history

Which commit each production deploy was built from is kept in [deployment-history.md](deployment-history.md). Add a row there after every deploy.

## Release notes

Write short release notes for each deploy and share them with the group admins. A useful shape:

- **New**: features users can see
- **Improved**: smaller changes and fixes
- **Under the hood**: infrastructure changes such as new tables, and anything admins must do after deploying

Build the list from the merged PRs since the last release (`git log --first-parent`).
