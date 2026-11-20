# Tools › PDF Compressor

Shrinks scanned PDFs (signed contracts, certificates) with Ghostscript. No AI, no paid API.

- **Endpoint:** `POST /tools/pdf/compress?quality=small|standard|high` (multipart field `file`)
  - Protected by the global JWT guard (Google login, allowed domains only).
  - Returns the compressed PDF directly. Result details are in the `X-Original-Size`, `X-Compressed-Size`,
    `X-Page-Count`, `X-Resized-To-A4`, `X-Kept-Original` and `X-Output-Filename` headers.
- **Web page:** `/tools/pdf-compressor` (left nav › Tools).
- **Presets:** small = 100 dpi (team default), standard = 150 dpi, high = 300 dpi.
- **Phone scans:** iPhone scans store each page as a photo on a very large page (about 27 × 45 in).
  When page 1 is more than 1.3 × A4, pages are fitted to A4 so downsampling actually applies.
- **Nothing is stored:** upload and output live in a temp folder removed right after the response.
- **Guards:** PDF only (checked by file header), max 200 MB, one job per user, 20 files per user per day,
  2 jobs at a time per server instance. Only metadata is logged (user, file name, sizes, duration).

Tested on 32 real scanned contracts (2.7 GB in total): 111 MB → 1.5 MB, about 2 seconds per file, text readable.

## Deployment notes

1. **Install Ghostscript in the API image**, for example `RUN apt-get update && apt-get install -y ghostscript`.
   Set `GHOSTSCRIPT_PATH` if it is not on `PATH`. Ghostscript is AGPL: fine for this internal, unmodified use.
2. **Cloud Run request size:** Cloud Run limits HTTP/1 request bodies to 32 MiB, so 100 MB uploads will be
   rejected as is. Either enable HTTP/2 end-to-end on the service, or switch the upload to a signed
   Google Cloud Storage URL and compress from the bucket.
3. **Memory/timeout:** give the API at least 1 GiB and a request timeout of 5 minutes or more.
4. The daily limit is in memory per instance. Move it to the database if strict limits are needed.
