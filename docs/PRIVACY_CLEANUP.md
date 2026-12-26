# Privacy Cleanup

Follows a data breach check: shows what was exposed and how serious it is, gives a checklist, helps file
removal requests and tracks them.

> Privacy Cleanup helps reduce your public exposure and secure your accounts. Previously stolen or
> distributed copies of your information may still exist. Complete removal cannot be guaranteed.

## What it does and does not do

- **Sends nothing to any company.** This app has no provider API for filing removals, so every removal is
  a guided manual task with an official link. "Run All Supported Actions" adds tracker entries.
- **Never verifies a removal.** It does not visit provider pages, so "Removal Confirmed" is the user's own
  report and needs written evidence.
- **Does not verify email ownership.** There is no mail service. The app shows only what the public breach
  sources return, stores a masked address, and each provider checks ownership itself.
- **Letters** are built in the browser from English templates. The name and email typed there never reach
  the server.

## Identity and data

There are no accounts. The first save creates a random private key, kept in the browser; the server keeps
only a keyed hash of it. Every record is filtered by its owner, and another user's id returns 404.

| Stored | Encrypted |
|---|---|
| Breach names, data types, masked email | Yes |
| Notes, evidence, affected site of a request | Yes |
| Severity, counts, statuses, dates, provider, data category | No |

Never stored: passwords, full email addresses, leaked values, letters.

## Severity

| Level | Assigned when |
|---|---|
| Critical | Government ID or financial information was exposed |
| High | Passwords, or two or more of date of birth, address and phone |
| Medium | One of phone, address, date of birth, or five or more breaches |
| Low | Otherwise, including no breach found |

The data types come from the breach sources and describe each breach, so not every type has to concern
this person. When a source gives no types, none are invented.

**Progress** = (checklist items done + removal requests sent) / (applicable checklist items + requests not
cancelled). Confirmed removals are counted separately.

## Removal providers

Edit `backend/app/data/removal_providers.json`. A link is only shown when its host is in `TRUSTED_HOSTS`
(`backend/app/services/removal_registry.py`). `checked_on` is the date the link loaded; `null` means it
was not confirmed by an automated check.

| Provider | Region | Link loaded on 2026-12-26 |
|---|---|---|
| Have I Been Pwned opt-out | Any | Yes |
| Google: Results about you, removal form, outdated content | Any | Yes |
| Microsoft Bing report a concern | Any | No (refused) |
| Spokeo, PeopleConnect | US | Yes |
| Whitepages, BeenVerified, TruePeopleSearch, FastPeopleSearch | US | No (refused) |
| California DROP | California | No (refused) |
| Affected-site account deletion (JustDeleteMe directory) | Any | Yes |
| Data deletion letter | Any | No page: the user sends the letter |

Processing time is shown only where the provider states it (Spokeo).

## Database

Seven new tables: `cleanup_users`, `cleanup_preferences` (includes reminder settings), `cleanup_sessions`,
`cleanup_actions` (security recommendations), `removal_providers`, `removal_requests`,
`removal_request_events`. No existing table changes.

```bash
cd backend
python migrate.py             # create missing tables, load providers
python migrate.py --rollback  # drop the cleanup tables and their data
```

The app also creates missing tables at startup.

### The live site needs a hosted database

Vercel's disk is temporary, so without one the saved progress is lost (the dashboard says so). In the
Vercel dashboard: project **cybersaathi → Storage → Create Database → Neon**, pick the free plan and
connect it to the project. That sets `DATABASE_URL`; then redeploy. Keep `IDENTIFIER_HASH_KEY` unchanged.

## Settings

All optional, see `backend/.env.example`: `DATABASE_URL`, `CLEANUP_ENCRYPTION_KEY`,
`CLEANUP_RETENTION_DAYS`, `CLEANUP_PURGE_DAYS`, `CLEANUP_PROVIDERS_FILE`. No API keys are needed.

## API

All under `/api/cleanup`. Apart from the first three, send `Authorization: Bearer <key>`.

| Method and path | Purpose |
|---|---|
| `GET /providers?language=en\|ne` | Registry |
| `POST /analyse` | Severity and actions for findings; stores nothing |
| `POST /workspace` | New private key (5 per 10 minutes) |
| `GET /workspace`, `GET /export` | Everything saved |
| `DELETE /workspace` | Erase it |
| `PATCH /preferences` | Region, retention, reminders |
| `POST /sessions` | Save a check (`consent: true`) |
| `PATCH /actions/{id}` | Done, to do, not applicable |
| `POST /requests` | Add tracker entries (`consent: true`, duplicates return `exists`) |
| `PATCH /requests/{id}` | Status, evidence, notes, follow-up date |

## Limits

- A check with more than 200 breaches keeps details for the first 200; the rest are counted, with their
  data types.
- Rate limits are per server instance.
- Follow-up reminders appear inside the app and as a calendar file; no email or push.
- Retention is applied when a workspace is next opened.
- Tested on SQLite; the Postgres table definitions compile but have not run against a real server.
