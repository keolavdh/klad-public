# Versioning

Klad's version is a number in three parts, **MAJOR.MINOR.PATCH** (for example `1.4.2`), following
[Semantic Versioning](https://semver.org). It's shown in **Notebooks › ⋯ › About Klad**, with the
Cloudflare deployment it's running as.

The first release is **1.0.0**.

## Which number goes up

Look at the change from the point of view of someone using Klad, and of someone running their own copy.
Use the highest row that applies.

| Part | Goes up when | Examples |
|---|---|---|
| **MAJOR** (`1.4.2` → `2.0.0`) | Something that worked stops working, or people have to do something after updating. | A page or notebook format older versions of Klad can't read · notes move to a different place in Drive · everyone has to reconnect Google Drive · a setup change in `wrangler.jsonc` or Cloudflare (a new binding, a new secret, a different Access setup) · a feature is removed |
| **MINOR** (`1.4.2` → `1.5.0`) | Something new that doesn't break anything that's already there. | A new tool, page layout or export · a new import · a new setting or menu item · a format change that older Klad still reads (it just ignores the new part) |
| **PATCH** (`1.4.2` → `1.4.3`) | A fix or polish, with nothing new to learn. | A bug fix · wording, colours, spacing · faster saving or drawing · a fix to the tests or README only |

When MINOR goes up, PATCH goes back to 0. When MAJOR goes up, both go back to 0.

If a release mixes changes, the biggest one decides: a new feature plus three fixes is a MINOR release.

### How the formats inside Klad relate

Klad's files carry their own format numbers, separate from the app's version:

- each page's SVG has `"v": 1` in its ink data
- each notebook's `_notebook.json` has `"v": 2`

Raise one of these only when the file's layout changes. Then:

- if older Klad can still open the file (it ignores what it doesn't know) → **MINOR**
- if older Klad would lose or misread something → **MAJOR**, and make the new Klad still read the old format

## How to release a new version

1. Finish and test the change: `npm test` plus the browser tests (see the README).
2. Raise the version with **one** of these:
   ```powershell
   npm version patch   # 1.4.2 → 1.4.3
   npm version minor   # 1.4.2 → 1.5.0
   npm version major   # 1.4.2 → 2.0.0
   ```
   This does everything in one go:
   - changes `version` in `package.json` (the only place the number is typed)
   - updates the cache name in `public/sw.js` to `klad-<version>`, which makes every device fetch the
     new app files the next time Klad opens (`scripts/sync-version.mjs` does this)
   - commits both and tags the commit `v<version>` (for example `v1.5.0`)
3. Add a short entry to `CHANGELOG.md` saying what changed, newest first.
4. Push the commit and its tag:
   ```powershell
   git push --follow-tags
   ```
   Pushing the tag also publishes the public copy of Klad, with your settings replaced (see
   "Publishing a public copy" in the README).
5. Deploy:
   ```powershell
   npm run deploy
   ```
   The deploy first checks that `public/sw.js` matches `package.json`, and stops if it doesn't. Fix
   it with `node scripts/sync-version.mjs`.

The Worker reads the version straight from `package.json`, so there's nothing else to update.

## The version and the deployment

**About Klad** shows two things:

- **Version** — the number above. It only changes when you run `npm version`.
- **Deployment** — Cloudflare's ID for the deploy that's running (the same ID as under **Workers &
  Pages › klad › Deployments**) and when it was deployed. Every `npm run deploy` makes a new one.

So deploying the same version twice (for example, after changing a setting in `wrangler.jsonc`) keeps
the version and gets a new deployment. That's expected. If the code changed, raise the version first.

## When Klad updates on each device

Klad keeps its files on each device so it works offline. When the version changes, the cache name in
`public/sw.js` changes with it, so the next time someone opens Klad while online it loads the new
version. Their notes aren't affected: they live in Google Drive and in a separate store on the device.
