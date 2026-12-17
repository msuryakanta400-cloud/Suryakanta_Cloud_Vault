# Suryakanta Cloud Vault
**Your Files. Your Cloud. Your Control.**

A cloud storage website with Google Drive as the storage, Supabase for records and Cloudflare Pages for hosting.
Set-up instructions are in [DEPLOYMENT.md](DEPLOYMENT.md).

## Layout
| Path | Contents |
|---|---|
| `public/` | Frontend: `index.html` (home), `dashboard.html` (library), `admin.html`, CSS, JS, icon, security headers |
| `functions/api/[[path]].js` | The one Pages Function serving `/api/*` |
| `server/` | Router, route handlers (auth, drive, files, downloads, records, admin), Google, Supabase and security code |
| `database/` | `schema.sql`, `policies.sql` |
| `tests/` | API tests and a local preview with fake data |

`public/` is separate so that SQL, docs and server code are never served as web pages.
File-type icons are drawn by `public/assets/js/file-icons.js`, so there are no separate image files.

## Commands (Node 20+, no packages needed)
    npm test                 # API tests against in-memory fakes
    npm run preview:local    # UI at http://localhost:8788 with FAKE files; password test-password-123

The preview starts with Drive "not connected", and Google sign-in cannot complete against fake credentials.
To run against real services: copy `.env.example` to `.dev.vars`, fill it in, then `npx wrangler pages dev public`.

## How access works
- Every file is private unless a row in `file_visibility` says `public`. Publishing a folder does not publish its contents.
- A public file inside a private folder appears at the top level for visitors.
- Admin: click the Account button five times, then enter the password. The server enforces everything; the clicks only reveal the prompt.
- Downloads: the form is saved first, then a link valid for 2 minutes is issued. Visibility is checked again when the link is used.
- Delete moves to Drive trash unless "Delete permanently" is ticked.
- Connecting a different Google account makes everything private again.
- Visitor previews are off by default (Admin > Drive), because a preview would bypass the download form.

## API
| Route | Access |
|---|---|
| `GET /api/public/files` | Public |
| `POST /api/downloads/request`, `GET /api/downloads/file` | Public (rate limited / signed link) |
| `GET /api/files/preview` | Admin, or public files when previews are on |
| `POST /api/auth/login`, `GET /api/auth/session`, `POST /api/auth/logout` | Login / session |
| `GET /api/drive/status`, `POST connect`, `POST disconnect`, `GET callback` | Admin |
| `GET /api/files`, `GET files/download`, `POST files/{folder,rename,move,delete,visibility,upload-session}` | Admin |
| `GET /api/records`, `records/:id`, `records/export` | Admin |
| `GET /api/admin/overview`, `admin/audit`, `POST admin/settings` | Admin |

## Limits to know
- Visitor form details are not verified: anyone can type any name or email.
- Cloudflare's free plan allows 10 ms CPU and 50 subrequests per request. Very large drives (tens of thousands of files)
  or thousands of public files may need the paid plan.
- Uploads go straight from the browser to Google. An interrupted upload restarts from the beginning on Retry.
- Google Docs, Sheets and Slides download as .docx, .xlsx, .pptx (Google caps exports at 10 MB).
- Word, Excel and PowerPoint files you uploaded cannot be previewed; download them instead.
- CSV export holds up to 40,000 records.
