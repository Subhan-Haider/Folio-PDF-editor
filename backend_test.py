import subprocess, sys, io, json, zipfile
import pymupdf as fitz
import pikepdf as q
from PIL import Image, ImageDraw


def run(data, op, **opts):
    data = json.dumps(dict(op=op, **opts)).encode() + b"\n" + data
    proc = subprocess.run(
        [sys.executable, "-I", "process_pdf.py"], input=data, capture_output=True
    )
    assert proc.returncode == 0, (op, proc.stderr)
    print(op, len(proc.stdout), flush=True)
    return proc.stdout


doc = fitz.open()
p = doc.new_page(width=400, height=600)
img = Image.new("RGB", (400, 600), "gray")
draw = ImageDraw.Draw(img)
draw.polygon([(55, 44), (365, 50), (340, 550), (32, 500)], fill="white")
buf = io.BytesIO()
img.save(buf, format="PNG")
p.insert_image(p.rect, stream=buf.getvalue())
p.insert_text((100, 230), "PDF editor test")
raw = doc.tobytes()
for op in ("docx", "pptx", "xlsx"):
    output = run(raw, op)
    assert zipfile.is_zipfile(io.BytesIO(output))
    result = fitz.open(stream=run(output, op + "-in"), filetype="pdf")
    assert len(result) > 0
for op in ("jpg", "png"):
    Image.open(io.BytesIO(run(raw, op))).verify()
assert b"PDF editor test" in run(raw, "txt")
assert b"data:image" in run(raw, "html")
assert zipfile.is_zipfile(io.BytesIO(run(raw, "images")))
for op in (
    "compress",
    "scan",
    "filters",
    "crop",
    "resize",
    "flatten",
    "clean",
    "repair",
):
    output = run(
        raw,
        op,
        mode="Grayscale",
        contrast=1,
        brightness=3,
        crop=[10] * 4,
        size=[612, 792],
    )
    result = fitz.open(stream=output, filetype="pdf")
    assert result[0].get_pixmap().width == dict(crop=320, resize=612).get(op, 400)
encrypted = run(raw, "protect", password="testkey")
assert fitz.open(stream=encrypted, filetype="pdf").needs_pass
assert not fitz.open(
    stream=run(encrypted, "unlock", password="testkey"), filetype="pdf"
).needs_pass
