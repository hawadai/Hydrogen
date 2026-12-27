# Known limitations

- Detection is rule based. New wording and unfamiliar tricks will be missed, and a low score
  is not proof of safety.
- The official-domain list in `backend/app/data/brands.py` is maintained by hand and was not
  verified against each organisation. A missing domain causes a false warning.
- Submitted links are never fetched, so page content and redirect targets are unknown.
- The threat lists are only as new as the last download, and new scam sites are often missing
  from them. A missing address or number is not proof of safety. Phone complaint data covers the US
  only, and the extra message rules from ScannerKit are English only.
- Breach results depend on what the outside services know, and they can be unavailable or
  rate limited.
- OCR runs in the browser but downloads Tesseract and language files from a CDN on first use.
  Accuracy on Nepali screenshots has not been measured (only English was tried).
- Live camera QR scanning was not tested on a real device; image upload was.
- Community reports stay private until a moderator approves them at `/admin`, so someone has to
  check that screen regularly.
- Rate limiting is in memory and per process.
- Nepali wording should be reviewed by a native speaker before public release.
- Support contacts were checked on 2026-12-26. Khalti's site blocked the check, so no Khalti
  number is listed.
- Cyber Sathi AI can be wrong or slow, and Google's free tier can refuse requests when many people use it at once.
  The emergency steps and contacts work without it.
- The voice features and the Android app have not been tried on a real phone.

## Switched-off media detector

- The main media check reads metadata only and does not verify Content Credentials signatures.
- The detector's scores are uncalibrated and its two models have not been tested for accuracy
  here. Do not treat a score as proof. Only two public watermark patterns are checked, and no
  audio or lip-sync analysis is done. Review the model licences before public use.
- The detector has no sign-in. See [detector/README.md](../detector/README.md) before hosting it.
