# Deployment (free tiers)
Allow about an hour the first time. Menu names in these dashboards change now and then.

## 1. GitHub
1. Create a new **private** repository, `suryakanta-cloud-vault`.
2. Unzip the project and upload the *contents* of the folder, so `public/` and `functions/` sit at the repository root.
   On a computer: `git init && git add . && git commit -m "Initial" && git branch -M main && git remote add origin <your repo URL> && git push -u origin main`.
   On a phone, the web uploader may drop folders; a computer is much easier.

## 2. Supabase
1. supabase.com > New project.
2. SQL Editor: paste and run `database/schema.sql`, then `database/policies.sql`.
3. Project Settings > API: copy the **Project URL** and the **secret** (or legacy `service_role`) key.
   That key has full access. Put it only in Cloudflare.

## 3. Cloudflare Pages (first, to learn your address)
1. dash.cloudflare.com > Workers & Pages > Create > **Pages** (look for the "Deploy Pages" link) > Connect to Git.
2. Framework preset **None**, build command **empty**, output directory **public**.
3. Deploy, and note the address, e.g. `https://suryakanta-cloud-vault.pages.dev`.

## 4. Google Cloud
1. console.cloud.google.com > new project.
2. APIs & Services > Library > enable **Google Drive API**.
3. Google Auth Platform (OAuth consent screen): audience **External**, fill in the app name and your email.
4. Data access: add `openid`, `.../auth/userinfo.email`, `.../auth/drive`.
5. Audience > **Publish app** (status "In production"). In "Testing" status Google expires the connection every 7 days.
6. Clients > Create client > **Web application**. Authorised redirect URI, exactly:
   `https://YOUR-ADDRESS.pages.dev/api/drive/callback`
   (for local development also add `http://localhost:8788/api/drive/callback`).
7. Copy the Client ID and Client secret.

When you connect, Google warns that the app is unverified. For your own personal use choose Advanced > continue.
The full `drive` scope is needed to manage files that already exist. Offering this app to other Google users
would require Google's verification.

## 5. Variables and secrets
Cloudflare > your Pages project > Settings > Variables and Secrets (Production). Add as **Secret**:

| Name | Value |
|---|---|
| `SUPABASE_URL` | from step 2 |
| `SUPABASE_SERVICE_ROLE_KEY` | from step 2 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | from step 4 |
| `SESSION_SECRET` | 32+ random characters (password manager, or `openssl rand -base64 48`) |
| `TOKEN_ENCRYPTION_KEY` | a different 32+ random characters |
| `ADMIN_PASSWORD` | your admin password: at least 10 characters, ideally a long passphrase |
| `APP_URL` | `https://YOUR-ADDRESS.pages.dev` |
| `ALLOWED_GOOGLE_EMAIL` | optional: only this Google account may be connected |
| `APP_TIMEZONE` | optional, default `Asia/Kolkata` |

Then Deployments > **Retry deployment** so the values take effect.

## 6. Connect
Open your site > click the Account icon **5 times** > enter the password > **Drive** > **Connect Google Drive**.

## 7. Test checklist
- [ ] Upload a small file and a file over 100 MB
- [ ] It shows as Private, and a private browser window cannot see it
- [ ] Make it public; it now appears to visitors
- [ ] Download it as a visitor; the record appears under Records
- [ ] Create a folder, move, rename, delete (check Drive trash)
- [ ] Search, filter and sort together
- [ ] Export CSV
- [ ] Sign out; `/admin.html` sends you home
- [ ] Try it on your phone in light and dark mode

## Troubleshooting
| Problem | Fix |
|---|---|
| "The server is not configured yet" | A required secret is missing. Add it and redeploy. |
| `redirect_uri_mismatch` | The URI in Google must match the one shown on the Drive page. |
| "Database request failed" | Run both SQL files; check the URL and key. |
| Reconnect asked every week | Publish the Google app (step 4.5). |
| Site stops working after a quiet week | Free Supabase projects pause; resume it in Supabase. |
| Error 1102 | CPU limit on the free plan; see README limits. |
| Locked out after wrong passwords | Wait 15 minutes, or empty the `rate_limits` table. |

## Privacy
You are collecting visitors' names and email addresses. Tell them why, delete records you no longer need,
and check the data-protection rules that apply to you.
