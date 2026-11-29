# Klad

*Klad* (Nederlands, say "klaht") means a rough draft: the first version you scribble down, before it
becomes neat. A *kladblok* is a scratch pad. It can also mean a blot of ink.

A pen-first note-taking web app for iPad (Apple Pencil), Samsung tablets (S Pen) and Windows pens.
It runs as a Cloudflare Worker at **klad.example.com**, behind Cloudflare Zero Trust, and saves
notebooks to Google Drive. Everyone you let in through Zero Trust connects their own Google Drive and
sees only their own notes:

```
Google Drive
└── Notes/
    ├── Physics/
    │   ├── _notebook.json     ← order of pages and sections, and notebook settings
    │   ├── Page 1.svg         ← one file per page (a picture of the page, with the editable ink inside)
    │   ├── Page 2.svg
    │   └── Week 1/            ← a section: a folder, one level deep
    │       ├── Page 3.svg
    │       └── Page 4.svg
    ├── Meeting notes/
    └── Post-its/              ← the post-it board (not shown as a notebook)
        ├── _notebook.json     ← the order of the notes
        └── Note 1.svg         ← one square file per note, in its colour
```

Everything fits in the free plans of Cloudflare Workers, Cloudflare Zero Trust and Google Drive.

---

## What you need

- A Cloudflare account (free) with `example.com` added as a domain
- A Google account
- A computer with [Node.js](https://nodejs.org) 20 or later, for the one-time deploy

Setup takes about 30 minutes. You'll fill in four values in `wrangler.jsonc` along the way.

> Want a different address? Change `klad.example.com` in `wrangler.jsonc` (in `routes` and
> `PUBLIC_ORIGIN`) and use your address wherever this guide says `klad.example.com`.

## 1. Install

```sh
npm install
npx wrangler login
```

## 2. Put the address behind Cloudflare Zero Trust (Access)

Do this before the first deploy, so the app is never reachable without your sign-in.

1. Open **Zero Trust** in the Cloudflare dashboard. The first time, it asks you to pick a team name and the Free plan.
   (Cloudflare sometimes asks for a payment method here even on the free plan; nothing is charged.)
2. Go to **Access → Applications → Add an application → Self-hosted**.
3. Name it `Klad` and add the public hostname: subdomain `klad`, domain `example.com`, path left empty.
4. Set **Session duration** to something long, like **1 month**, so you aren't asked to sign in all the time.
5. Add a policy: **Action: Allow**, **Include → Emails →** the email addresses of everyone who may use Klad
   (or **Emails ending in** `@example.com` for your whole domain). Save. Each person signs in with
   their own email and gets their own notes.
6. Open the application again and copy its **Application Audience (AUD) Tag**.
7. Find your team domain under **Settings → Team name and domain**. It looks like `yourteam.cloudflareaccess.com`.

Put both into `wrangler.jsonc`:

```jsonc
"ACCESS_TEAM_DOMAIN": "yourteam.cloudflareaccess.com",
"ACCESS_AUD": "the long AUD tag",
```

**Let the home-screen icon through.** iPads fetch the home-screen icon without your Access sign-in,
so Access would block it and the icon would come out blank. Add a second application for just the
icons folder:

1. **Access → Applications → Add an application → Self-hosted**, name it `Klad icons`.
2. Public hostname: subdomain `klad`, domain `example.com`, **path `icons`**.
3. Add a policy: **Action: Bypass**, **Include → Everyone**. Save.

Only the app's icon images are in that folder, so nothing private is exposed.

Access protects the whole app at Cloudflare's edge. The Worker also checks the Access token on every
API request, so the API can't be reached by going around Access.

## 3. Let the app use your Google Drive

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project called `Klad`.
2. **APIs & Services → Library**: find **Google Drive API** and click **Enable**.
3. **Google Auth Platform** (called *OAuth consent screen* in older layouts):
   - **Branding**: app name `Klad`, your email as support and developer contact.
   - **Audience**: user type **External**. Then click **Publish app** so the status says **In production**.
     *This matters:* while an app is in "Testing", Google signs it out every 7 days.
   - **Data Access**: **Add or remove scopes** → tick `.../auth/drive.file`
     ("See, edit, create and delete only the specific Google Drive files you use with this app"). Save.
     This scope only lets the app see files it created, and Google doesn't require a review for it.
4. **Clients → Create client**: type **Web application**.
   Under **Authorised redirect URIs** add:
   `https://klad.example.com/auth/google/callback`
5. Copy the **Client ID** into `wrangler.jsonc` (`GOOGLE_CLIENT_ID`) and store the **Client secret** as a secret:

```sh
npx wrangler secret put GOOGLE_CLIENT_SECRET
```

(Wrangler may say the Worker doesn't exist yet and offer to create it: say yes.)

## 4. Deploy and connect

```sh
npm run deploy
```

Cloudflare connects the Worker to `klad.example.com` and sets up the DNS record and certificate
itself. If the deploy says the zone wasn't found, `example.com` isn't in the Cloudflare account you
logged in to with `wrangler login`.

Open `https://klad.example.com`, sign in through Cloudflare Access, then tap **Connect Google Drive**
and allow access. The app creates a `Notes` folder in your Drive. (To use a different name, change
`ROOT_FOLDER_NAME` before connecting.)

Everyone else you allowed in step 2 does the same with their own Google account. The first deploy also
sets up the Durable Object that keeps each person's Google sign-in; there's nothing to create by hand.

### More than one person

- Each person is known by the email they sign in to Cloudflare Access with. Their Google sign-in is
  kept in their own Durable Object (a small private store on Cloudflare), and the Worker only ever
  reaches their own Drive with it.
- Klad can only see files it made (Google's `drive.file` permission), so even in someone's own Drive
  it can't read anything outside their `Notes` folder.
- On a shared computer or tablet, each person's offline copies are kept separately in the browser.
- Removing someone from the Access policy stops them getting in. Their notes stay in their own Drive.
- People outside your Google Workspace can connect too, as long as the Google sign-in app is
  **In production** (step 3); in **Testing** it only works for the test users you list there.

## 5. Add it to each device's home screen

- **iPad (Safari):** Share button → **Add to Home Screen**.
- **Samsung tablet (Chrome or Samsung Internet):** menu → **Add to Home screen** / **Install app**.
- **Windows (Edge or Chrome):** the install icon in the address bar, or menu → **Apps → Install**.

It then opens full screen like an app, and keeps working offline.

---

## Using it

| | |
|---|---|
| **Pen** | Writes. Pressure-sensitive with Apple Pencil, S Pen and Windows pens. |
| **Fingers** | Scroll with one finger, pinch with two to zoom. Fingers never draw, and are ignored while the pen is in use. |
| **Mouse** | Draws by default. Turn this off in **⋯ → Draw with mouse**. |
| **Eraser** | *Whole stroke* removes any line it touches; *Partial* rubs out just the bit under it. A pen's eraser end, or the S Pen / Surface pen side button, erases too. |
| **Text** | Pick the **T** tool and tap the page (with the pen, mouse or a finger) to type with the keyboard. On lined pages each line sits on a rule. Tap typed text to edit it, or drag it to move it; tap away when you're done. The toolbar sets its colour, size (small, medium, large) and font. The erasers leave typed text alone; to remove it, delete its words, or lasso it and tap Delete. On an iPad you can also write into the box with the Pencil and it turns into text (Scribble). |
| **Fonts** | Inter is the default. Tap the font name in the toolbar to pick another: a short list, or **Other Google Font…** for any font on [fonts.google.com](https://fonts.google.com). Each font downloads once per device and is kept for offline use. PDFs use the same font, and their text can still be searched and copied. |
| **Lasso** | Draw around ink or text to select it, then drag inside the box to move it, tap a colour to recolour it, or Delete. |
| **Undo / redo** | Toolbar buttons, or Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y on a keyboard. |
| **Pages** | Opening a notebook shows all its pages as thumbnails. Tap one to write on it; the back button returns to the thumbnails. Each thumbnail's ⋯ button can delete that page. |
| **New pages** | Pages are A4. When you write on the last two lines of the last page (of the notebook, or of a section), a new page is added after it; tap › to carry on. You can also add a page any time with the add-page button, and it goes right after the page you're on, in the same section. |
| **Sections** | **Add → New section** on the page thumbnails. A section is a folder inside the notebook's folder in Drive, so pages in it are files in that folder. Tap a section's heading to fold it away; its ⋯ menu adds a page, renames it, or deletes it (keeping its pages in the notebook, or deleting them too). Making, renaming and deleting sections needs a connection; everything else works offline. Folders you make inside a notebook in Drive show up as sections too. |
| **Notebook covers** | Each cover shows the notebook's title, when it was made and when it was last edited. The paper edges behind it get thicker as it fills up (1–2 pages up to 100+). Pick a cover colour when you make a notebook (19 colours, or any colour from the rainbow button), and change it later from the notebook's ⋯ menu. |
| **Colours** | Pen, highlighter, text and post-it colours each have a rainbow button for any colour (strength and brightness, hue, or a hex code). Custom colours you've used show under **Recent**. On a dark post-it, dark ink shows in white so it stays readable, in exports too. |
| **Post-its** | The **Post-its** card at the top of Notebooks opens a board of square sticky notes. **Add** starts a new note at the front of the board; write on it with the pen like any page. Pick a note's colour in its ⋯ menu (on the board or in the editor); new notes use the colour you picked last. Drag notes to rearrange them, the same way as pages. **Share as image** sends a note to Google Keep or anywhere else as a picture. |
| **Reordering** | Drag pages and sections around the thumbnails. With a mouse, just drag. With a pen or finger, press and hold for a moment, then drag (a quick swipe still scrolls). Drop a page on a section's heading to put it in that section, or drag it out to take it out. A page's ⋯ menu can also move it to a section. The page arrows in the editor follow this order, through each section in turn. |
| **Import from Samsung Notes** | **Notebooks → ⋯ → Import from Samsung Notes**, then pick one or more `.sdocx` files (in Samsung Notes: open a note → ⋯ → **Save as file** → **Samsung Notes file**). Each note becomes a new notebook. Handwriting, highlighter and drawn shapes become editable Klad ink; long scrolling notes are split into A4 pages. Typed text, tables and pictures in Samsung notes aren't brought across yet. The first import downloads the 12 MB file reader once. |
| **⋯ menu** | Line spacing for the notebook (7 mm or 8.7 mm), fit page to width, delete page. |
| **Share menu** | Export this page or the whole notebook as a PDF, or **Share as image** (PNG). On iPad and Android, Share as image opens the share sheet, so you can pick Google Keep. On Windows it copies the image so you can paste it into keep.google.com. Turn **Include ruled lines** off for plain paper. |

**Saving and sync.** Every stroke is saved on the device straight away and sent to Google Drive a
couple of seconds later. The pill in the toolbar shows where things stand:

- **Saved to Drive**: everything is uploaded.
- **Offline · saved on this device**: it will upload when you're back online.
- **Sign in again**: your Cloudflare Access session expired. Tap to reload and sign in.
- **Reconnect Drive**: Google access was removed. Tap to connect again.

**Two devices, same page.** If the same page was changed on two devices before they synced,
nothing is lost: the version from the device that synced second is kept as a separate page,
named like `Page 3 (conflict, iPad 19 Nov 4.45 pm).svg`, right after the original.

**Files in Drive.** Each page is a normal SVG image, so Drive can preview it. Only edit notes in the
app. Renaming files is fine, but a page edited in another program can't be opened for editing here.

Deleting a notebook or page in the app moves it to the Google Drive bin, where you can restore it for
30 days.

## Costs

For a handful of people this stays well within the free plans:

- **Workers:** loading the app is free and unlimited. Saves are a few thousand requests a day at most,
  against a limit of 100,000. Each request does very little work (PDFs and images are made on your device).
  A font costs one request per device the first time it's used, and Cloudflare's cache answers it after that.
- **Durable Objects:** one per person, holding only their Google sign-in. It's asked about once an hour
  per person (when Google's short-lived access token runs out) or when a fresh Worker starts: a few
  dozen requests a day each, against a free limit of 100,000, and it sleeps in between.
- **Zero Trust:** free for up to 50 users.
- **Google Drive:** the API is free. Pages use your normal Drive storage (a full page is a few hundred KB).

## Files

```
VERSIONING.md          how the version number goes up, and how to release
CHANGELOG.md           what changed in each version
scripts/sync-version.mjs  copies the version from package.json into public/sw.js
scripts/publish-public.mjs  makes the public copy, with your settings replaced (run by
                       .github/workflows/publish-public.yml for every release)
src/worker.js          the Worker: Access check, Google sign-in (one Durable Object per person), Google Drive
public/index.html      the app
public/app.css         styles (light and dark)
public/js/app.js       screens, toolbar, pen input, export
public/js/ink.js       ink drawing, eraser, lasso, SVG / PDF / PNG
public/js/store.js     on-device storage and Drive sync
public/js/structure.js page and section order, and merging it between devices
public/js/fonts.js     Google Fonts for typed text: loading, measuring, and shapes for PDFs
public/sw.js           offline support
public/icons/          logo (logo.svg; logo-dark.svg for dark mode), wordmark.svg, favicon.svg and app icons
public/lib/            perfect-freehand (MIT), which shapes pressure-sensitive strokes
public/lib/sdocx/      sdocx (GPL-3.0, github.com/twangodev/sdocx), which reads Samsung Notes files
test/                  tests against a fake Google Drive and fake Access
```

Run the tests with `npm test`. Browser tests start a fake server with `node --import ./test/register.mjs test/serve.mjs`. For local development, copy `.dev.vars.example` to `.dev.vars` and run `npm run dev`.
`ALLOW_WITHOUT_ACCESS` skips the Access check and must never be set on the deployed Worker.

### Version and deployment shown in About Klad

**About Klad** shows Klad's version number (from `package.json`; how and when it goes up is in
[VERSIONING.md](VERSIONING.md), and what changed is in [CHANGELOG.md](CHANGELOG.md)). It also shows which deployment is running: Cloudflare's version ID (the same ID listed under
**Workers & Pages → klad → Deployments**) and when it was deployed. This comes from the
`version_metadata` binding in `wrangler.jsonc`:

```jsonc
"version_metadata": { "binding": "CF_VERSION_METADATA" },
```

### Publishing a public copy (without your settings)

Keep this repository private. A GitHub workflow publishes a copy of it to a second, public
repository every time you release a version, with everything that's yours replaced by placeholders:
your domain (`klad.example.com` in the copy), Access team domain, Access AUD tag and Google client ID,
plus any other value in `wrangler.jsonc`'s `vars`. Your Google client secret is never in the code (it's
a Cloudflare secret), and `.dev.vars` isn't in Git, so neither can be published. Before publishing,
the copy is checked; if any of your values or anything that looks like a secret is still in it,
nothing is published and the workflow fails, saying which file.

Set it up once:

1. Create an empty **public** repository on GitHub, e.g. `klad`.
2. Make a token that can write to it and nothing else: GitHub › **Settings › Developer settings ›
   Personal access tokens › Fine-grained tokens › Generate new token**. Under **Repository access**
   pick **Only select repositories** and choose the public repository; under **Permissions ›
   Repository permissions** set **Contents** to **Read and write**.
3. In this private repository: **Settings › Secrets and variables › Actions**.
   - **Secrets** tab › **New repository secret**: `PUBLIC_REPO_TOKEN` = the token.
   - **Variables** tab › **New repository variable**: `PUBLIC_REPO` = `your-name/klad`.
4. Optional: to replace other private words (your name, another domain) or leave files out, copy
   `scripts/public-copy.json.example` to `scripts/public-copy.json` and edit it. Commit it to this
   private repository; it's never published.

After that, each release published with `git push --follow-tags` (see [VERSIONING.md](VERSIONING.md))
updates the public repository with a commit and a matching tag, e.g. `v1.2.0`. To publish without a
release, open **Actions › Publish public copy › Run workflow**. To see exactly what would be published,
run `node scripts/publish-public.mjs ../klad-public-preview` and look in that folder.

### Source code link (optional)

To show where Klad's code is published in **About Klad**, add it to `vars` in `wrangler.jsonc`:
`"SOURCE_URL": "https://github.com/you/klad"`.

## Licences

Klad is free software under the **GNU General Public License v3** (see `LICENSE`): you may use, change
and share it, and anything you share that's built from it must be shared under the same licence.
That's required because Klad includes sdocx (below), which is GPL v3.

Klad includes [opentype.js](https://github.com/opentypejs/opentype.js) (MIT licence, see
`public/lib/opentype.LICENSE`) to draw typed text into PDFs. Fonts come from Google Fonts, which are
free to use under their own open licences.

Klad includes [sdocx](https://github.com/twangodev/sdocx) for reading Samsung Notes files. sdocx is
licensed under the GNU GPL v3 (see `public/lib/sdocx/LICENSE`).
