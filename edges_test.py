"""Check actual corrected PDF pixels for light, dark and angled sheets."""

import io, json, subprocess, sys
import pymupdf as fitz
from PIL import Image, ImageDraw

source = fitz.open()
cases = [(237, 253), (220, 44), (30, 110), (25, 250)]
for i, (bg, fg) in enumerate(cases):
    img = Image.new("L", (640, 480), bg)
    draw = ImageDraw.Draw(img)
    points = (
        [(86, 50), (560, 83), (515, 432), (57, 394)]
        if i != 3
        else [(245, 25), (550, 164), (400, 455), (70, 305)]
    )
    draw.polygon(points, fill=fg)
    draw.rectangle((3, 2, 17, 14), fill=255)
    for y in range(170, 310, 16):
        draw.rectangle((192, y, 395, y + 4), fill=55)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    p = source.new_page(width=640, height=480)
    p.insert_image(p.rect, stream=buf.getvalue())
res = subprocess.run(
    [sys.executable, "-I", "process_pdf.py"],
    input=json.dumps(dict(op="scan", dpi=72)).encode() + b"\n" + source.tobytes(),
    capture_output=True,
)
assert res.returncode == 0, res.stderr
pdf = fitz.open(stream=res.stdout, filetype="pdf")
assert len(pdf) == len(cases)
for p, (_, fg) in zip(pdf, cases):
    pix = p.get_pixmap()
    for x, y in [(20, 20), (620, 20), (620, 460), (20, 460)]:
        assert abs(pix.pixel(x, y)[0] - fg) < 4, (p.number, x, y, pix.pixel(x, y))
print("PDF scan corner checks passed")

# A page with no enclosing outline must still take the line-based deskew path.
page = fitz.open()
p = page.new_page(width=640, height=480)
for y in range(100, 390, 40):
    p.draw_line((80, y), (550, y + 32), width=3)
res = subprocess.run(
    [sys.executable, "-I", "process_pdf.py"],
    input=json.dumps(dict(op="scan", dpi=72)).encode() + b"\n" + page.tobytes(),
    capture_output=True,
)
assert res.returncode == 0, res.stderr
pdf = fitz.open(stream=res.stdout, filetype="pdf")
pix = pdf[0].get_pixmap()


def first_line(x):
    return next(y for y in range(80, 145) if pix.pixel(x, y)[0] < 100)


assert abs(first_line(110) - first_line(510)) < 4
print("Line-only deskew passed")
