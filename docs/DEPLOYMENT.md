# Deployment

GitHub Actions checks every push and pull request. Vercel’s Git integration builds feature branches and pull requests as Previews. The checked-in Vercel configuration disables automatic deployments from `main`. The default production path is a maintainer release of the exact `main` commit whose push CI passed.

## Local development

With Node.js 22 installed, run `npm ci` once and then `npm run dev`. Open `http://127.0.0.1:5173` or the URL Vite prints if that port is occupied. Vite reloads the dashboard as files change. The local server uses the same disabled submission handler as Vercel. A POST to `/api/submissions` or a nested submission route returns HTTP 503. Local testing requires no Vercel account, Blob token, or Turnstile secret.

## GitHub setup

1. Push the initial project and `package-lock.json` to `main`. In **Actions**, confirm the **CI** workflow completes and reports **Dashboard quality gates**.
2. In **Settings → Rules → Rulesets**, create a branch ruleset targeting `main`, set enforcement to **Active**, and leave the bypass list empty. Require a pull request and the **Dashboard quality gates** status check, select **GitHub Actions** as its source when offered, and require the branch to be up to date before merging. Block force pushes and branch deletion. Require a maintainer review if the repository has another eligible reviewer.
3. If using classic branch protection, set the same options for `main` under **Settings → Branches** and enable **Do not allow bypassing the above settings**. Use one protection mechanism. The check is a single unconditional job with seven required steps after installation. Keep its name stable and unique.
4. Verify on a feature PR that a pending or failing **Dashboard quality gates** check blocks merge and that GitHub requires another successful run after a base branch update. Once merged, find the separate **push** run on `main` in **Actions → CI**.

GitHub Free supports these protections for public repositories. Private repositories may require an eligible GitHub plan. If protection is unavailable, enforce release gating on Vercel by keeping automatic `main` deployments disabled and using the exact-SHA production procedure below. PRs and CI still work, but GitHub cannot enforce the merge restriction in that configuration. [GitHub ruleset availability and settings](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)

The [Require dashboard CI on main ruleset](https://github.com/SubliminalSpaces/subliminal-dashboard/rules/28891046) is active on this public repository. It requires an up-to-date pull request and the **Dashboard quality gates** check from GitHub Actions, blocks force pushes and branch deletion, and has an empty bypass list.

## Vercel project setup

The [dashboard project in Vercel](https://vercel.com/alexander-freedmans-projects/subliminal-dashboard) is connected to `SubliminalSpaces/subliminal-dashboard` and uses Node.js 22, Vite, and Vercel Authentication. The [production dashboard](https://subliminal-dashboard.vercel.app) uses the project's Vercel-provided domain. To restore the Git connection, grant the organization’s Vercel GitHub App access to the repository and connect it under **Settings → Git**. This grant is separate from signing in to Vercel.

1. In Vercel select **Add New → Project** and import the dashboard’s GitHub repository. Install or authorize the Vercel GitHub App for this repository if prompted. For a GitHub organization, the app may need an organization owner’s approval.
2. Use the repository root and the **Vite** framework preset. Select **Node.js 22.x** to match `.nvmrc` and `package.json`. Use the checked-in install command `npm ci`, build command `npm run build`, and output directory `dist`. The build runs both data validators before writing output.
3. Set **Settings → Environments → Production → Branch Tracking** to `main`. Keep `git.deploymentEnabled.main` set to `false` in `vercel.json` for the default workflow. Leave the project’s Ignored Build Step on **Automatic** to allow feature-branch deployments. Confirm **Settings → Git** lists the intended repository.
4. In **Deployment Protection**, use **Vercel Authentication** with **Standard Protection** for Preview and generated deployment URLs. Use the project’s default Vercel production domain if you have no custom domain. Verify that pushing to `main` does not create a new automatic production deployment.

This repository is public, so the private organization repository restriction described in Vercel's Git guide no longer applies. Verify that the Vercel project can connect to this organization repository and that the account can deploy a feature-branch commit. Vercel's limits page also describes restrictions on connecting Hobby projects to organization repositories, and Hobby can restrict deployments by commit author. If the connection or Preview is unavailable on the current account, create or link an unconnected project with `vercel link` and use the CLI Preview and staged production procedures below. [Vercel Git requirements](https://vercel.com/docs/git) · [Vercel limits](https://vercel.com/docs/limits#connecting-a-project-to-a-git-repository) · [Deployment protection](https://vercel.com/docs/deployment-protection)

## Environment variables

Vercel applies the response headers in `vercel.json` across the site. The Content Security Policy allows the same-origin MapLibre worker and published media, with Cloudflare Turnstile as the external script and frame origin. The **Streets & boroughs** toggle uses the OpenFreeMap connection allowance for vector tiles and label glyphs. Inline styles support map positioning and chart rendering. Vercel’s HTTPS response includes a two-year HSTS policy for the serving hostname. After changing the policy, check the map with the reference layer enabled, published media, and the Turnstile form in a Preview. [Vercel response headers](https://vercel.com/docs/headers/response-headers) · [Cloudflare Turnstile CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)

Set these through **Vercel → Project Settings → Environment Variables** using the **Preview** and **Production** scopes individually. The form and API are disabled unless Production is explicitly enabled and configured.

| Variable                  | Preview           | Production                                                                                                    |
| ------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `SUBMISSIONS_ENABLED`     | `false` or unset. | Set `true` only when the form is ready to receive submissions.                                                |
| `BLOB_READ_WRITE_TOKEN`   | Unset.            | Use the server-side token scoped to the private production store.                                             |
| `TURNSTILE_SECRET_KEY`    | Unset.            | Use the production widget’s server-side secret.                                                               |
| `VITE_TURNSTILE_SITE_KEY` | Unset.            | Use the production widget’s public site key.                                                                  |
| `SUBMISSIONS_HOSTNAME`    | Unset.            | Set the exact host configured on the widget, for example `subliminal-dashboard.vercel.app`, without a scheme. |
| `SUBMISSIONS_RATE_SALT`   | Unset.            | Set a random server-side secret for private per-IP rate counter keys.                                         |
| `SUBMISSIONS_INVITE_CODE` | Unset.            | Optional server-side invitation code for restricted rollout.                                                  |

Keep Blob and Turnstile secrets out of GitHub Actions, Git, and every `VITE_` variable. The workflow uses fixtures and a mock HTTP response and has only read access to the repository. Changing Vercel environment variables takes effect on a new deployment. Once enabled, test the Turnstile widget and a private JPG or PNG upload on the configured hostname. The form caps photographs at 4 MiB to fit the Vercel request body limit. [Vercel environment variables](https://vercel.com/docs/environment-variables)

## Preview deployments

Push a feature branch and open a PR. Use the Vercel Preview link on the PR to review that revision. For an external fork, Vercel may require maintainer authorization before creating the Preview. Check the Preview’s environment label and confirm that a POST to `/api/submissions` and any nested submission route returns 503 from the application when authenticated.

With an unconnected Vercel project, a maintainer can run `vercel deploy` from a clean checkout of the reviewed feature-branch or PR SHA, using the linked project. The command creates a Preview with the Preview environment variables. Share the resulting URL with reviewers who have access to the project.

If Vercel requires a Production deployment before it will accept the first Preview, stage the verified `main` commit with `vercel deploy --prod --skip-domain` using the production procedure below. The first build can stay staged while subsequent Preview builds are tested.

Keep draft research exports outside the dashboard checkout’s public directories and Git history. Vercel builds Previews independently of GitHub Actions. The Vercel build runs the same static data validation, so a bundle rejected by that validator also fails the Preview build.

## Publication and geography gates

- Validate and approve the bundle in the Subliminal Engine before opening the dashboard PR. Follow the engine’s `docs/PUBLICATION.md`, including its disclosure and media permissions review. The dashboard checks the engine’s v2 schemas, approval metadata, the exact file inventory, SHA-256 hashes, and media references. Approval metadata and hashes cannot establish whether a human reviewed the release. Review the corresponding engine approval record in the PR.
- Use `npm run import:publication -- <approved-release-directory>` to copy an approved bundle into `public/data/releases/<releaseId>/` and atomically activate it in `public/data/active-release.json`. CI and Vercel verify every retained bundle because any file under `public/` can be requested directly. The schema snapshot comes from `src/publication/schema.js` at engine revision `1fa861709b4cd5bdc497975e53fed52568c93fdc`.
- Put normalized subway geography under `public/geography/`. Supply both `stations.geojson` (one Point per unique `properties.stationId`) and `routes.geojson` (one LineString or MultiLineString per unique `properties.routeId`). The gate checks collection shape, unique IDs, coordinate ranges, and route geometry. Verify source provenance and network completeness when importing the official datasets.
- The atlas requires the checked-in geography and shoreline assets. It can run without a research publication and shows research empty states in that configuration. Synthetic fixtures stay outside `public/`.

## Production

### Default release procedure

1. In GitHub, open **Actions → CI**, filter to **push** runs on `main`, and match the full commit SHA against the current tip of `main`. Open the run and confirm **Dashboard quality gates** finished with **Success**. A PR run, a successful run for a different SHA, and a skipped, canceled, or pending run do not qualify.
2. In Vercel, create a staged production deployment for that SHA. For an exact source checkout, use the authenticated Vercel CLI and a clean checkout of the verified SHA from `origin/main`. Link it to the correct Vercel project with `vercel link` and run `vercel deploy --prod --skip-domain`. Use the deployment URL printed by the CLI. Keep account credentials local to the maintainer and keep `.vercel/` out of Git.
3. Smoke-test the staged URL, including the publication pointer if a release is present and the expected submission behavior. Verify the deployment is in **Production** and corresponds to the reviewed SHA. Recheck that this SHA is still the release candidate on `main` and promote it with `vercel promote <deployment-url>`. Verify the production URL serves that deployment. [Vercel staged production builds](https://vercel.com/docs/deployments/promoting-a-deployment)

### Optional Git-driven production promotion

Use this option only if the Vercel project can require a GitHub check for the production domain you actually serve. With automatic `main` deployments still disabled, go to **Settings → Build and Deployment → Deployment Checks**, select **GitHub**, and require **Dashboard quality gates** for Production. Turn on automatic production aliasing as required by this feature. Verify against a disposable project or domain that the pending or failed **push** check for the same SHA keeps the live domain on its prior deployment, including if using a Vercel-provided domain. After that test, enable `main` Git deployments via a reviewed PR and retain the GitHub protection on `main`. Vercel may stage a Production build before Actions finishes. The configured check gates the traffic switch. If the GitHub check is unavailable or fails to govern the live domain, keep the default manual release flow. [Vercel Deployment Checks](https://vercel.com/docs/deployment-checks)

## Rollback

In **Vercel → Deployments**, find the immediately previous working deployment that served production and select **Instant Rollback**, or run `vercel rollback <deployment-url>`. Verify the production URL, its publication pointer, and submission behavior. Hobby supports rollback to the immediately previous production deployment while it is retained. Rollback restores that deployment’s environment configuration as well as its files.

Open a revert PR or a fix PR and release it through the same gate. If the previous deployment is unavailable, revert the relevant changes in Git, wait for CI on the new `main` commit, and release it using the standard procedure. Vercel can turn off production auto-assignment after rollback, and undoing a rollback can re-enable it. Confirm the chosen gate before restoring automatic releases. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

## Troubleshooting

| Symptom                                                        | Check                                                                                                                                                                                                                |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The PR check stays pending or cannot be required               | Confirm Actions is enabled, run CI once on a branch, and check the exact job name and GitHub Actions source in the ruleset. Check whether a fork workflow awaits approval.                                           |
| `npm ci` reports a lockfile mismatch                           | Use Node 22, update dependencies and the lockfile together, and rerun `npm ci`.                                                                                                                                      |
| A publication fails validation                                 | Read the failed artifact name. Re-export and validate in the engine, then copy the approved bytes unchanged. Formatters and line-ending conversions can change hashes.                                               |
| A Preview is missing                                           | Check the Vercel Git connection, fork authorization, Hobby collaborator restrictions, build logs, and the branch’s deployment settings.                                                                              |
| Production does not move after merge                           | This is expected in the default setup. For optional automatic promotion, verify that Vercel sees the **push** check for the deployment SHA, production aliasing is enabled, and the project is out of rollback mode. |
| A Preview can submit or appears to have production credentials | Check which deployment the domain points to, verify the Vercel variable scopes, and rebuild after removing any mis-scoped variables. Revoke any production credential exposed to a Preview.                          |
