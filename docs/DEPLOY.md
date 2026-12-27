# Deploy

## Vercel (one link, free plan)

The root [vercel.json](../vercel.json) publishes the frontend and the API together using
Vercel Services (in beta). From the project folder:

```powershell
npx vercel login
```

```powershell
npx vercel link
```

```powershell
npx vercel env add IDENTIFIER_HASH_KEY production
```

```powershell
npx vercel --prod
```

Use a long random string for `IDENTIFIER_HASH_KEY`. Set `DATABASE_URL` to a hosted Postgres
database: without it, reports are kept in temporary storage that is erased when the server restarts.
The Scam Dashboard needs two more settings, see [SCAM_DASHBOARD.md](SCAM_DASHBOARD.md).
Uploads are limited to 4 MB there.

The build also downloads the threat lists. A hosted copy starts from the lists saved at publish time; the running server tries to refresh them
daily, but a serverless host can pause that, so publish again now and then to be sure.

**Before publishing**, run `python prepare.py` in `backend`. ftc.gov refused downloads from Vercel
when this was tried, so the US phone complaint list on the live site is the copy from your computer.
It is marked out of date on screen once it ages, and only publishing again renews it.

The `detector` service is not published. To bring it back, add it to `vercel.json`, take it out of `.vercelignore` and set
`VERCEL_SUPPORT_LARGE_FUNCTIONS=1` on the project. It installs from `detector/pyproject.toml`, which uses the OpenCV package
made for servers without a screen.

The live copy is at https://cybersaathi-coral.vercel.app. It is not connected to GitHub, so a push
does not update it; run the deploy command again.

## Render (keeps reports, paid disk)

Use [render.yaml](../render.yaml) (New > Blueprint) for the API and set `CORS_ORIGINS` to the
frontend address. Deploy `frontend` to Vercel or Netlify with `VITE_API_URL` set to the API
address. This route has not been tried on a live host.
