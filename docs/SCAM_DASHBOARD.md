# Nepal Scam Dashboard

Page: `/scam-dashboard`. Report form: `/report-scam`. Staff panel: `/admin`.

## What visitors see

Counts of reports sent to this site, published warnings, a map of scam news by province, the newest stories, each type of
scam in the news (how it works, how to stay safe), news trends, official advisories, community reports and what to do if
targeted. The practice quiz, alerts and source list are folded away at the bottom.

Only approved visitor reports are counted, and the page says they are not official national figures. The map counts news
stories that name a place, not scams.

Stories are picked and grouped by simple word rules in `backend/app/services/dashboard_news.py`. They can
miss a story or file it under the wrong type. Court and corruption cases are left out on purpose.

## News sources

Checked every 30 minutes (`/api/jobs/sync`). JSON APIs are read first; their RSS stand-ins are read only
when the API cannot be reached. Admin → Sources shows each one with Test connection, Sync now and Enable.

The two Google News feeds are included but **switched off**: the feed states it is for a personal feed
reader, non-commercial use only, and news.google.com's robots.txt bars automated reading.

Table names: external news and official advisories are `external_articles` (told apart by `kind`), verified
warnings are `warnings`, and statistics are calculated from the records when asked, so there is no
statistics table. Sorting details are in `article_meta`, last-check counts in `source_state`.

## Before publishing: two settings

Add these in the Vercel website (CyberSaathi project > Settings > Environment Variables, Production),
then publish.

| Name | Value | Why |
|---|---|---|
| `CRON_SECRET` | A long random value (command below) | Lets the scheduler run the source updates. Without it they stay off. |
| `ADMIN_SETUP_KEY` | A second long random value that you keep for a few minutes | Lets you create the first administrator. |

This PowerShell command puts a random value on your clipboard:

```powershell
[guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N') | Set-Clipboard
```

`DATABASE_URL` and `IDENTIFIER_HASH_KEY` are already set on the live site. New tables are created
automatically; existing tables are not changed.

## After publishing

1. Open `/admin`. Enter the setup key, a user name and a password of 12 characters or more.
2. Remove `ADMIN_SETUP_KEY` from Vercel. It only works while there are no accounts.
3. In the Sources tab, press "Refresh now" on a source and check that it says connected.
4. In Vercel, check that the two schedules (`scam-sources`, `scam-daily`) have run.

## Daily moderation

Every new report is private and marked unconfirmed. Open `/admin` (link at the bottom of every page):

- **Community reports**: Approve shows a report on `/reports` as Unverified, Approve as verified adds the Verified label,
  Reject keeps it private. Use verified only with supporting evidence or an official source. "Edit public text" replaces
  the person's own words; leave out private details. Only approved reports are shown or counted in public.
- **Scam messages**: approve a message before it appears in the library.
- **Warnings**: publish evidence-backed warnings. Only these are sent as alerts.
- **News sources**: add police, bank or wallet advisories by link, or import CSV/JSON.
- **Corrections**: answer requests to correct or remove something.
- **Staff accounts** (administrators only): add moderators, switch accounts off, set a new password for someone.
- **My password**: change your own. If the only administrator forgets theirs, run `python admin_user.py <name>` in
  `backend` with the live `DATABASE_URL`.

## Demonstration case desk

`/demo-desk` looks like a site of its own and shows how a police cyber unit could receive reports. It uses a made-up name
and says on every screen that it is not Nepal Police. Keep it that way: a copy of a real police site would mislead people.
Every new report appears there and in `/admin` at once; rejecting it removes it from the desk. Officers see the redacted
text, not the screenshot. Add an account under Staff accounts with the role "demo desk officer"; it cannot open `/admin`.

## Sources

A source shows as connected only after a successful fetch.

| Sources | State |
|---|---|
| Nepal Rastra Bank, Onlinekhabar (two languages), Kathmandu Post, Ratopati (two), TechPana, ICT Frame, Nepali Telecom, Khabarhub, myRepublica, Rising Nepal, Nepal News, PhishDestroy | Fetched successfully in testing on 26 Dec 2026. Only scam or cyber safety items are kept. |
| Nepal Police, Cyber Bureau, NTA, eSewa, Khalti, Nepal Telecom, Ncell | No usable feed or API found. Add advisories by link. |
| Integrated Anti-Cyber Scam Center | No public data. Needs their permission. |
| Google Safe Browsing | Needs `SAFE_BROWSING_API_KEY`. Used by the Link Scanner only. |
| abuse.ch URLhaus | Not built: it lists malware addresses, not Nepal scams. |
| Government or research datasets | None found. Import one if you obtain it. |

## Updates and schedules

- Open pages update by themselves (server-sent events). The LIVE badge shows only while connected.
- Vercel calls `/api/jobs/sync` every 30 minutes and `/api/jobs/daily` at 08:00 Nepal time. On the
  free plan a run can start up to 15 minutes late.
- By hand: `python jobs.py` in `backend`.
- The daily job deletes screenshots older than 180 days, expired sign-ins and unconfirmed
  subscriptions, and on Sundays sends the weekly summary.

## Optional

| Setting | Effect |
|---|---|
| `SITE_URL` | Address used in alerts. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Turns on email alerts. Browser alerts work without it. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Adds Cloudflare's check to the report form, on top of the built-in one. |

## Privacy and security

- Phone numbers, emails, account numbers, codes and names are removed automatically, and a
  moderator checks again. Automatic removal can miss things, so read before approving.
- Screenshots are re-saved without hidden data, stored encrypted and seen by staff only.
- Provinces with fewer than five reports are hidden, and enough others to stop subtraction.
- Demo, rejected, duplicate and fraudulent reports are not counted. News and advisories are never
  counted as incidents.
- Passwords are hashed, sign-ins expire after 8 hours, repeated failures lock the account, and
  staff actions are logged.
- Database row level security is not used: only the server connects to the database.

## Differences from the original request

- One `warnings` table covers official and community-verified warnings.
- Statistics are calculated from reports when asked, so there are no stored statistics tables.
- The staff panel is in English only.

## Not yet tested

- Live updates to an already open page on Vercel. The scheduled updates and the Postgres database do work there.
- Browser and email alerts being delivered.
- Turnstile, and Nepali wording by a native speaker.
