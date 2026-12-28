# Campus browser checks

Proposed CI addition for #203 only. No existing workflows, credentials, database services or release gates change. Review the new read-only workflow before merging. It runs synthetic API fixtures against the Vite development server for both desktop Chrome and Pixel 7. It does not verify PostgreSQL or real session behavior.

From the root after npm ci and Playwright Chromium installation, run
`npm run test:browser --workspace frontend -- campus-activation.spec.mjs campus-workspace.spec.mjs`.
Review keyboard focus, overflow, denied sections, role changes and identity switches. Manual screen-reader and real institution checks remain required.

Invitation UI depends on #204. For the stacked workspace branch, include the targeted student invitation unit suite, lint and build before browser checks. Keep controls inside preview. The Learning page uses the campus query parameter from a notification and authenticates the recipient via the API. Acceptance never activates a registration.

The combined workflow is specific to the stacked frontend review. It pairs the UI with a fixed #204 backend revision inside a disposable checkout. It copies tests/campus/campus-live.mjs into the Playwright test directory only in CI. Seeded accounts use actual sessions. Unrelated shell traffic and account presentation are simulated. The Campus API uses Express and a disposable PostgreSQL service. Remove the pinned checkout after the branches land and use the integrated source.

Job 161112081295 passed both desktop and mobile with Express, migrated PostgreSQL, an activated Campus, invitation acceptance and denied staff access for the learner. The extended check continues with the Organization invitation service and the Grade School HTTP API for academic setup, assignment, duplicate registration and suspension. These additional steps do not exercise the administrative forms.
