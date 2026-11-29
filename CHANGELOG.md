# Changelog

What changed in each version of Klad, newest first. How the numbers work: [VERSIONING.md](VERSIONING.md).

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
