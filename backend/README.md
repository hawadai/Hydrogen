# CyberSaathi API

The server behind the website. Start it with the steps in [Setup](../docs/SETUP.md), then open
http://127.0.0.1:8000/docs to try the endpoints. They are described in [API](../docs/API.md).

```
app/
  routes/      HTTP endpoints
  detectors/   link, message, email, phone, QR and media checks, risk engine and catalog
  services/    assistant, plans, reports, scam news, breach and link services
  models/      database tables
  schemas/     request and response shapes
  middleware/  rate limits, size limits, headers
  data/        brands, emergency guidance, quiz, news sources, demo fixtures
  scannerkit/  checks from ScannerKit Free 4.0
tests/         pytest suite (uses a temporary database)
```

To add a warning sign: add it to `detectors/catalog.py` (weight and EN/NE text), raise it from
a detector, add advice in `detectors/risk.py`, and write a test.
