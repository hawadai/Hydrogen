# CyberSaathi API

Setup and deployment are in the [project README](../README.md). Endpoints are in
[docs/API.md](../docs/API.md).

```
app/
  detectors/   url, message, email, phone, qr, media, shared risk engine and catalog
  routes/      HTTP endpoints
  services/    reports, optional external APIs
  middleware/  rate limits, size limits, headers
  data/        brands, emergency guidance, quiz, demo fixtures
tests/         pytest suite (uses a temporary database)
```

To add a warning sign: add it to `detectors/catalog.py` (weight and EN/NE text), raise it from
a detector, add advice in `detectors/risk.py`, and write a test.
