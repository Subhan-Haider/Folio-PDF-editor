"""Format round trips and API validation. Run with the app listening on localhost:3111."""

import io, json, urllib.request, urllib.error, zipfile, xml.etree.ElementTree as ET
from PIL import Image
import pymupdf as fitz

url = "http://localhost:3111/api/process"


def request(op, b, expect=200, origin="http://localhost:3111", **kwargs):
    body = (
        b'--test\r\nContent-Disposition: form-data; name="file"; filename="upload"\r\n\r\n'
        + b
        + b'\r\n--test\r\nContent-Disposition: form-data; name="options"\r\n\r\n'
        + json.dumps(dict(op=op, **kwargs)).encode()
        + b"\r\n--test--\r\n"
    )
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Content-Type": "multipart/form-data; boundary=test",
            "Origin": origin,
        },
    )
    try:
        r = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e:
        r = e
    data = r.read()
    assert r.status == expect, (op, r.status, data[:200])
    print(op, r.status, len(data), flush=True)
    return data


pdf = fitz.open()
pdf.new_page(width=300, height=400).insert_text((40, 60), "Folio")
one = pdf.tobytes()
for fmt in ("webp", "bmp", "tiff"):
    img = request(fmt, one)
    assert Image.open(io.BytesIO(img)).format == fmt.upper()
    out = fitz.open(stream=request(fmt + "-in", img), filetype="pdf")
    assert out[0].rect.width == 600
svg = request("svg", one)
assert ET.fromstring(svg).tag.endswith("svg")
pdf.new_page()
assert len(zipfile.ZipFile(io.BytesIO(request("svg", pdf.tobytes()))).namelist()) == 2
request("txt", b"bad", 400)
request("resize", one, 400, size=[0, 0])
request("txt", one, 403, origin="https://example.org")
request("missing", one, 400)
