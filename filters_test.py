import pymupdf as fitz, subprocess, sys, json
import numpy as np

pdf = fitz.open()
p = pdf.new_page(width=220, height=210)
p.draw_rect(p.rect, fill=(0.81, 0.76, 0.75))
p.insert_text((20, 120), "Real text", fontsize=14)
data = pdf.tobytes()


def render(mode, **opts):
    args = dict(op="filters", mode=mode, brightness=0, contrast=1, dpi=72, **opts)
    b = subprocess.check_output(
        [sys.executable, "-I", "process_pdf.py"],
        input=json.dumps(args).encode() + b"\n" + data,
    )
    d = fitz.open(stream=b, filetype="pdf")
    return np.frombuffer(d[0].get_pixmap().samples, dtype="uint8").reshape(210, 220, 3)


base = render("Color")
clear = render("Clear text")
assert np.array_equal(clear[25:40,25:40], base[25:40,25:40])
assert clear[105:125,20:90].std() > base[105:125,20:90].std()
auto = render("Auto")
assert auto.mean() > base.mean()
assert auto.min() < 40
assert np.any(auto[:, :, 0] != auto[:, :, 2])
pdf.new_page(width=220, height=210)
batch = subprocess.check_output(
    [sys.executable, "-I", "process_pdf.py"],
    input=json.dumps(dict(op="filters", mode="Auto", brightness=0, contrast=1, dpi=72)).encode()
    + b"\n" + pdf.tobytes(),
)
with fitz.open(stream=batch, filetype="pdf") as result:
    assert result[0].get_pixmap().samples == auto.tobytes()
    assert min(result[1].get_pixmap().samples) == 255
for mode in ("Enhanced", "Denoise", "Whiten", "Reduce shadows"):
    out = render(mode)
    assert np.any(out != base)
    if mode in ("Whiten", "Reduce shadows"):
        assert out.mean() > base.mean()
gray = render("Color", saturation=0)
assert np.array_equal(gray[:, :, 0], gray[:, :, 2])
assert np.any(render("Color", sharpness=2) != base)
print("Filters passed")
