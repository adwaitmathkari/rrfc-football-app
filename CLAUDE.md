# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

RRFC football group app: users, polls, games (blue vs white teams, scores) and win/loss/draw stats. `requirements.txt` is the original feature spec (prose, not Python deps). Phone OTP from the spec is not implemented; the superadmin resets passwords instead (temporary password + `mustChangePassword`).

- `FE/`: React 19 + Vite + MUI + react-router, TypeScript.
- `BE/node/`: Express 5 + TypeScript + zod. **This is the backend deployed to AWS.**
- `BE/java/`: Spring Boot equivalent of the same API (local only).
- `iac/`: Terraform for AWS (Lambda, API Gateway, DynamoDB, S3 + CloudFront).

## Commands

No test suite or linter exists. Verify changes with typecheck and by running the app.

```sh
# Local DynamoDB (Docker): DynamoDB Local on :8000, creates tables, admin UI on :8001
cd BE && docker compose up -d

# Config: copy BE/.env.example -> BE/.env (shared by both backends), FE/.env.example -> FE/.env.local

# Node backend (:4000), run from BE/node
npm run dev            # tsx watch
npm run typecheck
npm run seed:admin     # creates/promotes the superadmin from ADMIN_* in BE/.env
npm run build:lambda   # esbuild bundle -> dist-lambda/index.mjs

# Java backend (:8080), run from BE/java
./mvnw spring-boot:run

# Frontend (:5173, strictPort), run from FE
npm run dev
npm run typecheck
npm run build

# Deploy (needs AWS credentials + Terraform state, owner only)
iac/scripts/deploy.sh
```

## Architecture

**Two interchangeable backends, one contract.** Node and Java implement the same `/api/*` routes, DTOs, error shape (`{ error }`) and DynamoDB schema, and share `BE/.env` (Java imports it via `spring.config.import`). They must use the same JWT secrets so tokens are accepted by either. An API change must be made in both, or deliberately only in Node with the Java gap noted. The FE picks one at build time via `VITE_BACKEND=node|java` (`FE/src/api/backends.ts`).

**Auth.** Short-lived access token (HS256 JWT, `typ: access`) is returned in the JSON body and kept **in memory only** in `FE/src/api/client.ts`. Long-lived refresh token is an httpOnly, SameSite=strict cookie scoped to `/api/auth`. On 401 the FE client calls `/api/auth/refresh` once (shared promise for concurrent calls) and retries. Roles: `user`, `admin`, `superadmin`. Node guards are `requireAuth` / `requireAdmin` / `requireSuperAdmin` in `BE/node/src/auth/middleware.ts`, mounted per router in `app.ts`. FE role checks are in `FE/src/utils/roles.ts`.

**Data (DynamoDB).** Tables are `${TABLE_PREFIX}users|polls|games`, all keyed by `id`. `users` has GSIs `email-index` and `phone-index`. The schema is defined in two places that must stay in sync: `BE/dynamodb/create-tables.sh` (local) and `iac/dynamodb.tf` (AWS). Lists use full table scans (`scanAll` in `BE/node/src/db.ts`), which is fine at group scale. Guest players are `users` rows with `guest: true` and no email, phone or password, so they cannot log in or be admins.

**Stats are denormalized.** `wins/losses/draws` live on each user and are adjusted by deltas whenever a game's teams or score change. The game write and all user stat updates run in one `TransactWriteCommand` (`BE/node/src/repositories/games.ts`, mirrored in Java `GameRepository`). Any change to game editing or deletion must keep these deltas correct.

**Layering (Node).** `routes/*` (zod validation from `validation.ts`, throw `HttpError` from `errors.ts`) -> `repositories/*` (DynamoDB access, DTO mapping such as `toSelfDto` vs public DTOs). Timestamps come from `time.ts`.

**AWS deployment.** `src/lambda.ts` loads JWT secrets from SSM Parameter Store into `process.env` *before* dynamically importing `app.ts`, because `config.ts` validates env at import time. Lambda runs Node 22 on arm64 (esbuild targets node22). CloudFront serves the FE from S3 and routes `/api/*` to API Gateway on the same origin, so the production FE is built with `VITE_NODE_API_URL=""` and empty `CORS_ORIGIN` disables CORS. Terraform state holds the generated secrets and is git-ignored.
