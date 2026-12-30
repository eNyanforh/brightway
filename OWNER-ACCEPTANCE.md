# BrightWay • local owner walkthrough

## Upgrade an existing demo for applicant contact

Stop BrightWay with Ctrl+C. Keep Docker running. In Ubuntu open the clean checkout, fetch the branch and check out the A08 revision in [PR 246](https://github.com/eNyanforh/brightway/pull/246). Run these commands from that checkout.

```bash
node backend/owner/local.mjs upgrade &&
node backend/owner/local.mjs start
```

Upgrade generates the database client and applies pending migrations to the labeled local demo container. It does not seed or reset. If it fails, stop and review the error.

1. As demo_member, open My applications → Administrative Assistant. Older submissions start private. Enter a fictional name and chosen@example.test, optionally add a fictional phone, select BrightWay, confirm sharing and click Enable contact. For a new application these fields appear before submission. Save a draft and confirm the employer cannot see it. Change an answer or contact field and check that consent clears.
2. As demo_school, open Riverbend → Applications → the submitted application. Check that only the supplied contact details appear and no recruitment controls return. Choose Message applicant and send a test question. No connection request should be needed.
3. As demo_member, open the notification or Messages → Job application messages. Check the organization and vacancy, then Reply to employer. Refresh the employer view to see the reply. Personal messaging still requires a connection.
4. On a disposable application only, confirm Stop contact. Reload as the employer. Expect no contact details or messaging controls. Withdrawal also ends contact. Previously downloaded files and details already seen cannot be recalled. Use Report a concern for inappropriate messages.

Use synthetic records only. This guide uses a new checkout and an isolated Docker database. The local tool never needs a production connection, cloud key or card. The recovery commit before local tooling is `3d70b01a259fff10804ce2fb473ac3c15c83b0c1`. Use the newer tested commit printed in [PR 246](https://github.com/eNyanforh/brightway/pull/246) for this walkthrough.

## Set up once

On Windows use PowerShell as administrator for `wsl --install -d Ubuntu` if WSL2 is absent. Restart if prompted and finish setting up the Ubuntu user. Install Docker Desktop, use its WSL2 engine, enable Ubuntu under Settings → Resources → WSL Integration and start Docker. Keep the checkout inside Ubuntu home, away from OneDrive and /mnt/c. Use Ubuntu for every command below. On macOS use Terminal, Docker Desktop and Git. Install Node 24.22.1 with your existing Node version manager (for nvm use `nvm install 24.22.1 && nvm use 24.22.1`). Check that Git has read access to this private repository. A 16 GB computer only needs one database container, the Node API, Vite and a browser. Leave other development servers off ports 5000 and 5173.

```bash
set -e
node -v
docker info >/dev/null
cd "$HOME"
git clone --single-branch --branch integration/agent3-campus-245 https://github.com/eNyanforh/brightway.git brightway-owner
cd brightway-owner
git fetch origin integration/agent3-campus-245
git checkout --detach FETCH_HEAD
git rev-parse HEAD
```

Compare the output with the SHA in the PR. If different, check out the exact approved SHA before continuing. Never copy in an existing .env. From the fresh root run

```bash
npm ci
node backend/owner/local.mjs init
node backend/owner/local.mjs start
```

Init creates a randomly named PostgreSQL 16 container with an anonymous Docker volume, a random password and a loopback-only port. It sets DATABASE_URL and DIRECT_URL to bw_owner_demo, generates the Prisma client, applies the committed migrations with prisma migrate deploy inside that local database and creates the records. Start re-discovers the port, provides temporary process variables, binds Express to 127.0.0.1:5000 and launches Vite on 127.0.0.1:5173 with its existing API proxy. No manual SQL, staging Compose stack or separate backend terminal is needed. Keep this terminal open.

## Your keys and sample accounts

In a second private terminal in the same Ubuntu distribution or macOS account run

```bash
cd ~/brightway-owner
node backend/owner/local.mjs accounts
node backend/owner/local.mjs code member
```

Each line gives an alias, login username and random password. Use the alias with code, and the full demo_ username in the browser. Request a code only when prompted. It rotates every 30 seconds. After a successful login wait for a new code before repeating. Sign out between users or use separate browser profiles. Your local OS account controls both factors in this simulation. Never share the terminal or upload ~/.brightway-owner-v1. This private directory holds disposable credentials, local messages, keys and file bytes. Keep it out of cloud sync. Local codes work only with the synthetic enrollments.

Open [personal login](http://127.0.0.1:5173/login) and [management login](http://127.0.0.1:5173/superadmin/login). Use 127.0.0.1 consistently. Accounts also prints the three organization links.

## Walk through the product

1. **Personal and social.** Sign in as member. Open Profile for the approved fictional identity and two credentials. On Explore open one school post, publish an achievement, reload and confirm a single post. Search demo_friend, check Network, reply to the welcome message and check notifications as friend. A blank blue portrait is a local placeholder. To test signup, log out, visit /register and use a new address such as trial01@example.invalid. Retrieve the email code with `node backend/owner/local.mjs mail`. Use only a fictional portrait. No delivery leaves this sandbox. A new user must still complete onboarding and review before verified publishing.
2. **Verification and management.** Use /superadmin/login. Try verify for the pending education and experience records of demo_pending. Assign, review and request a correction or approve. Return as pending to inspect the result and continue manual verification. Try agent and approve with a fresh organization request created via /organizations/new. Use support to answer a synthetic /help case, moderate to handle a synthetic report, operations for authorized counts, billing for billing access and root for Super Admin oversight. Capabilities determine the available tools. The first help case, report and new organization request are interactive exercises. A reviewer cannot see unrelated management tools.
3. **Opportunities.** Sign in as member and open /opportunities. Use the Research assistant Job, complete the fictional declarations and submit once. Confirm the receipt and one Submitted record in My Applications. As school, open the Riverbend workspace, then Applications. Review the name, answers, any attachments and verified credentials at submission. Check current public verification via the profile link. Expect no private credential evidence, shortlist, interview, decision or offer controls. If you already shortlisted the member on an earlier build, expect Submitted while the vacancy is open. The old notification may remain in history. Use the pre-submitted friend account to test withdrawal. Close the vacancy as school, then confirm Closed for member and Withdrawn for friend. Use a fresh synthetic vacancy for repeats. Hiring takes place outside BrightWay.

   **Other opportunities.** Keep the Scholarship, Challenge and Event examples. Use authorized reviewers for scholarship selection, interviews and award decisions, event registration and decisions, and challenge participation, team invitations and project submission within their active windows. Check applicant notifications and saved status after reload. Use fictional documents only.
4. **Learning and admissions.** Browse /learning as member and open each fictional program and intake. Apply once. As the corresponding administrator use Programs and Admissions to review the submitted example from friend and the new application. Confirm a decision does not grant teaching or finance rights.
5. **Campus.** Use school for Riverbend, training for Juniper or college for Harbour. Open the printed workspace URL and select Campus. Inspect the calendar, placement and delegated access. Use registrar for registration and compare with the academic and billing controls. Sign in as pupil, trainee or student and open /learning?view=campus. Check the matching institution only. As teacher check Mathematics and the Number patterns result (16/20). As instructor inspect the Welding workshop and Safe weld competency. As lecturer check the programming class and First steps lesson. As student read the lesson and confirm staff tools are unavailable. Only the existing higher-education foundation is in scope.
6. **Family and finance.** Parent should see permitted Riverbend records. Sponsor has separate time-limited statement grants for pupil and trainee and no academic authority. Use finance to review an LRD 1,200.05 tuition statement. Record a synthetic manual payment of LRD 200.04 with a unique reference. Expect one receipt and LRD 1,000.01 remaining. Try the same reference again, confirm no second receipt, then use a separate eligible approver for a correction. Compare daily totals with individual entries. Keep platform charges separate. Revoke sponsor access as the learner and retry from a fresh session. Previously displayed information can remain on a disconnected device.

For formal follow-up use the [19 institutional cards](docs/development/virtual-campus/ROLE_CASES.md). This convenience fixture shares some staff across sites and is unsuitable for witnessed separation-of-duty certification. Use unrelated personal accounts for outsider checks. Approval for minors, automation of progression, formal Degree award and transcript issuance, Degree sponsorship, real payments and public preview remain outside this exercise.

## Stop, reopen and reset

Press Ctrl+C in the start terminal. For a full stop, then run `node backend/owner/local.mjs stop`. Restart Docker Desktop when needed and in ~/brightway-owner run `node backend/owner/local.mjs start`. Do not repeat init to restart. Wait for a fresh TOTP if testing again within 30 seconds.

To discard only this sandbox after stopping the application, first verify you no longer need its test work. The following commands permanently discard its Docker database, local keys, mail and files, then regenerate them. The tool verifies the original container ID, name and label. Never prune Docker or reset a shared database. The same sequence recovers a failed migration or seed if the container was created.

```bash
cd ~/brightway-owner
node backend/owner/local.mjs reset DELETE-DEMO
node backend/owner/local.mjs init
node backend/owner/local.mjs start
```

## Boundaries and troubleshooting

- Synthetic-only sandbox, one installation per OS user. The demo database uses its own privileged local user for migration and runtime. No hosted security or role certification. Do not expose ports, forward the site publicly, reuse passwords or provide cloud environment files.
- The app uses its existing HTTP routes and access checks. A process-local adapter writes private object bytes to disk and captures Resend requests for @example.invalid addresses only. Signup, access checks, MFA, rate limits and validation still run. The local MFA generator is a convenience for the owner, not a second independent device. Data windows are relative to initialization. Reset for a fresh intake after deadlines.
- Use text lessons for the first walkthrough. Campus attachment scanning requires /usr/bin/clamscan with current definitions in Linux. On Ubuntu use `sudo apt update && sudo apt install clamav` and confirm definitions are current before testing. Missing scanner or a rejected file must fail closed. On native macOS use text lessons or a Linux environment for this scanner. No background production workers, real email, real storage, live transfers or simulated passage of time. The local process runs opportunity and billing reminders while open. Do not infer hosted delivery or recovery from a local pass.
- If startup fails, check Docker, Node version, disk space, the exact checkout, and both ports. Run from the Linux filesystem in WSL. Keep the system clock synchronized. If denied, check the correct identity realm, current organization, explicit assignment, grant, MFA and status. A blocked unassigned user or draft/expired record is expected. An authorized actor blocked after fresh login, a duplicate posting or a cross-tenant read warrants investigation.
- Record the SHA from `git rev-parse HEAD`, alias, organization, browser and width, UTC, steps, expected and observed result, and a redacted screenshot. Never send passwords, codes, cookie values, private URLs or keys. Stop immediately on unauthorized disclosure.

## Optional hosted decision

Keep [private staging](PRIVATE-STAGING.md) paused. For occasional synthetic testing start with Ubuntu 24.04, Docker Compose, 4 vCPU, 8 GB RAM and ≥80 GB SSD. Use the reviewed loopback-only HTTPS proxy behind VPN or SSH and trusted TLS. Use separate PostgreSQL 16 projects for staging and restore, pooled runtime and restricted direct migration roles, private R2 buckets by purpose, allowlisted Resend and independent MFA secrets. Keep Campus on a separately approved private preview. Security owns grant checks, document scanning and account reviews. Operations owns patches, health, cleanup heartbeat, redacted alerts, encrypted daily off-site copies and witnessed database plus object restore within four hours with at most 24 hours of loss.

Budget in USD per month, subject to usage, taxes and provider review. A $48 DigitalOcean host plus light Neon usage ($5–30) and $10–35 for objects, email, monitoring, DNS and backups gives $63–113. Alternatively use the same host and a dedicated managed DigitalOcean PostgreSQL node around $30.45 plus the same allowance, about $89–114. Add temporary recovery compute as used. Confirm private connectivity, regional policy, database extensions, access restrictions and pricing before any purchase. [Compute](https://www.digitalocean.com/pricing/droplets) · [Neon](https://neon.com/pricing) · [Managed database](https://www.digitalocean.com/pricing/managed-databases). No provisioning is part of local setup.

