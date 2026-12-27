# Campus browser checks

Proposed CI addition for #203 only. No existing workflows, credentials, database services or release gates change. Review the new read-only workflow before merging. It runs synthetic API fixtures against the Vite development server for both desktop Chrome and Pixel 7. It does not verify PostgreSQL or real session behavior.

From the root after npm ci and Playwright Chromium installation, run
`npm run test:browser --workspace frontend -- campus-activation.spec.mjs campus-workspace.spec.mjs`.
Review keyboard focus, overflow, denied sections, role changes and identity switches. Manual screen-reader and real institution checks remain required.

Invitation UI depends on #204. For the stacked workspace branch, include the targeted student invitation unit suite, lint and build before browser checks. Keep controls inside preview. The Learning page uses the campus query parameter from a notification and authenticates the recipient via the API. Acceptance never activates a registration.
