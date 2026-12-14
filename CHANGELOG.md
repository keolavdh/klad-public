# Changelog

What changed in each version of Klad, newest first. How the numbers work: [VERSIONING.md](VERSIONING.md).

## 2.2.1

- Fixed: importing a Klad page failed with "isn't a Samsung Notes file" when the file came without
  its .svg ending or a file type (as tablets' and cloud services' file pickers often hand them over).
  Klad now looks inside each file to tell a Klad page from a Samsung Notes file.

## 2.2.0

- **Import Klad pages (.svg)**: Notebooks → ⋯ → **Import notes** (and a notebook's Add menu) now take
  SVG files saved by Klad, as well as Samsung Notes files. Handy for templates, and for pages copied
  out of Google Drive, which Klad can't otherwise see. Each file becomes a note with its own layout;
  a tall one is split into A4 pages.

## 2.1.1

- Better palm rejection on Samsung tablets (and iPads with Pencil hover): touches are ignored while
  the S Pen hovers above the screen, and for a second after it lifts (was 0.7 s); a palm-sized contact
  is ignored once the pen has been used; and if the side of your hand scrolls the page just before the
  pen comes down, the page goes back to where it was.
- New: **⋯ → Scroll with two fingers**, so a single touch (or a palm) does nothing at all.

## 2.1.0

- Samsung Notes import: choose where the notes go. **A new notebook** (the default, all of them in
  one), **a notebook you already have** (at the top level, in one of its sections, or in a **new
  section** made for them), or **a new notebook for each**. A notebook's **Add** menu also imports
  straight into it.
- An imported note whose title the notebook already has gets a number: *Lecture notes 2*.

## 2.0.0

Notes, like Samsung Notes, and OneDrive. (A major version: notebooks now group pages into notes,
which Klad 1.x shows as separate pages, and there's new optional setup for OneDrive.)

- A notebook now holds **notes**, each with a title and as many A4 pages as it needs. Cards and the
  editor show the title with the page count: *Site visit (3)*. Tap the title to rename a note.
- Each page is still its own SVG file, named after its note (`Site visit · 2.svg`). Saving uploads
  only the pages that changed, and a long note's pages load as you scroll to them.
- **Endless notes**, the default for new notes: the pages scroll on one under the other with dashed
  page breaks, and a new page is added as you write. Or switch a note to **A4 pages** (separate sheets).
- The red **margin line** is now optional, and off for new notes.
- **Join** notes: Select, pick two or more, choose the order and view. Each starts on a new page.
  Only the notebook's manifest changes, and Undo splits them again.
- **OneDrive** (optional, see step 3b of the README): each person picks Google Drive or OneDrive when
  connecting. Personal and work or school Microsoft accounts both work; notes go in OneDrive › Apps › Klad.
- **Copy everything** to the other service and switch to it, from the Notebooks ⋯ menu. Nothing is
  removed from where notes were; copying carries on where it stopped if interrupted.
- PDF export: one page per page file; writing that crosses a page break shows on both pages.
- Samsung Notes import makes one endless note per Samsung note.
- In A4 pages, writing at the bottom of the last page adds a page to the same note.
- Existing pages open as notes of one page with a margin, as before.
- Fixed: quick changes to a notebook while it was syncing could lose a page from its order.

## 1.0.1

- Fixed: connecting Google Drive failed with "Worker threw exception" (error 1101). The sign-in was
  being handed to a built-in Cloudflare method with the same name.
- Errors while connecting Google Drive now show a readable message instead of Cloudflare's error page.
- Klad's Google sign-in now asks only for access to the files Klad makes (`drive.file`), and no longer
  picks up permissions the same Google client ID was given for other apps.

## 1.0.0

The first numbered release.

- Pen-first notebooks of A4 lined pages, saved to Google Drive as folders with one SVG file per page
- Pen, highlighter, erasers, lasso, undo and redo; pages added automatically as you write
- Page thumbnails, sections (subfolders, one level deep) and drag to reorder pages and sections
- Post-its: a board of square sticky notes in any colour
- Typed text in any Google Font (Inter by default), in PDFs too
- Export to PDF and share as an image
- Import from Samsung Notes (.sdocx) as editable ink
- Notebook covers showing the title, dates and how full they are; any cover, ink or post-it colour
- Works offline and syncs when back online
- Several people can use one Klad behind Cloudflare Zero Trust, each with their own Google Drive
- The Klad logo and wordmark; About Klad with the meaning of *klad* in Nederlands
