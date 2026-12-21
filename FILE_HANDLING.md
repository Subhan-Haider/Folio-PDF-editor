# File handling review

## Implemented and checked

The processor receives multipart requests at the same origin. Incoming browser requests with mismatched origin hosts or cross-site fetch metadata are rejected. The route requires a declared length, checks file and options size, accepts two jobs per Node process, and stops a child on request abort, timeout or excessive output. The processor receives bytes and settings via pipes. The API avoids echoing library exceptions or logging document contents. Responses disable caching and content sniffing.

The Python worker checks operation names and input type, validates numeric ranges, limits decoded pixels and Office archive expansion, and limits image frame count. Pillow accepts WebP, TIFF and BMP through specific decoders. Animated WebP uses the first frame. TIFF frames become individual pages. Transparency is composited onto white. SVG export uses PyMuPDF with text as paths. Importing arbitrary SVG is intentionally excluded because XML and active content require a separate ingestion policy.

Run `.venv/Scripts/python.exe formats_test.py` while the server listens on port 3111 for format round trips, ZIP checks and HTTP error cases. Run `.venv/Scripts/python.exe backend_test.py` for existing conversion and processing regressions.

## Before hosting remotely

Keep the local service on a trusted interface. Origin checks do not authenticate callers. Deploy behind authenticated TLS and enforce body limits and per-user quotas at the edge. The handler buffers multipart form data. A timeout and pixel budgets cannot contain every malformed document or prevent high peak memory use. Run conversion inside a dedicated, network-isolated, nonprivileged worker with enforced CPU and memory limits, private temporary storage, minimal environment variables and patched parsers. Disable payload and password logging in infrastructure. Never treat a rewritten PDF as automatically sanitized. Review retention and the unlocked copy in local autosave. Ensure no uploaded document is sent to external scanning services without consent.

## Technical references

- [OWASP file upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) covers layered validation, processing limits and storage isolation.
- [Pillow image format handbook](https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html) documents codecs and frame behavior.
- [PyMuPDF page API](https://pymupdf.readthedocs.io/en/latest/page.html) describes rendering and SVG output.
