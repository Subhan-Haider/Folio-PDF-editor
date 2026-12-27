"""Local, one-request document processor. Binary input and output stay on pipes."""

import sys, io, json, zipfile, html, math, textwrap
import pymupdf as fitz
import pikepdf as q

fitz.TOOLS.mupdf_display_errors(False)
fitz.TOOLS.mupdf_display_warnings(False)
o = json.loads(sys.stdin.buffer.readline())
raw = sys.stdin.buffer.read()
op = o["op"]
dpi = max(36, min(400, int(o.get("dpi", 144))))
quality = max(10, min(100, int(o.get("quality", 82))))


class InputError(Exception):
    pass


def validate():
    supported = set(
        "docx-in pptx-in xlsx-in webp-in bmp-in tiff-in txt html png jpg images webp tiff bmp svg docx xlsx pptx protect unlock clean repair filters scan compress flatten resize crop".split()
    )
    if op not in supported:
        raise InputError("Unsupported operation.")
    if not raw or len(raw) > 150 * 1024**2:
        raise InputError("Invalid file size.")
    if not op.endswith("-in") and b"%PDF-" not in raw[:1024]:
        raise InputError("Expected PDF content.")
    if op == "protect" and len(o.get("password", "").encode()) > 127:
        raise InputError("Use a password up to 127 UTF-8 bytes.")
    if op == "resize" and (
        len(o["size"]) != 2 or not all(20 <= x <= 10000 for x in o["size"])
    ):
        raise InputError("Invalid page size.")
    if op == "crop":
        l, t, r, b = o["crop"]
        if min(l, t, r, b) < 0 or l + r >= 99 or t + b >= 99:
            raise InputError("Invalid crop margins.")
    if op == "filters" and not (
        0.2 <= o["contrast"] <= 3
        and -100 <= o["brightness"] <= 100
        and 0 <= o.get("saturation", 1) <= 2
        and 0 <= o.get("sharpness", 0) <= 2
    ):
        raise InputError("Invalid filter settings.")


def from_image():
    from PIL import Image, ImageOps

    fmt = op.partition("-")[0].upper()
    out = fitz.open()
    remaining = 120000000
    with Image.open(io.BytesIO(raw), formats=[fmt]) as image:
        for i in range(501):
            try:
                image.seek(i)
            except EOFError:
                break
            pixels = image.width * image.height
            remaining -= pixels
            if i == 500 or remaining < 0 or pixels > 36000000:
                raise InputError(
                    "Image too large. Reduce its resolution or frame count."
                )
            frame = ImageOps.exif_transpose(image).convert("RGBA")
            background = Image.new("RGB", frame.size, "white")
            background.paste(frame, mask=frame.getchannel("A"))
            blob = io.BytesIO()
            background.save(blob, format="PNG")
            k = min(1, 1200 / max(frame.size))
            page = out.new_page(width=frame.width * k, height=frame.height * k)
            page.insert_image(page.rect, stream=blob.getvalue())
            if fmt != "TIFF":
                break
    return out.tobytes(garbage=3, deflate=True)


def encode_page(p):
    if op == "svg":
        return p.get_svg_image(text_as_path=True).encode()
    from PIL import Image

    pix = render(p)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
    blob = io.BytesIO()
    kwargs = (
        {"quality": quality}
        if op == "webp"
        else {"compression": "tiff_deflate"}
        if op == "tiff"
        else {}
    )
    img.save(blob, format=op.upper(), **kwargs)
    return blob.getvalue()


def clean(b, password=None):
    with q.open(
        io.BytesIO(b), password=o.get("password", "") if op == "unlock" else ""
    ) as pdf:
        if op == "clean":
            if "/Info" in pdf.trailer:
                del pdf.trailer["/Info"]
            if "/Metadata" in pdf.Root:
                del pdf.Root["/Metadata"]
        buf = io.BytesIO()
        enc = q.Encryption(owner=password, user=password, R=6) if password else False
        pdf.save(
            buf,
            encryption=enc,
            compress_streams=True,
            recompress_flate=True,
            object_stream_mode=q.ObjectStreamMode.generate,
        )
        return buf.getvalue()


def render(p, res=dpi):
    if p.rect.width * p.rect.height * (res / 72) ** 2 > 36000000:
        raise InputError("Page too large. Lower the resolution.")
    return p.get_pixmap(dpi=res, colorspace=fitz.csRGB, alpha=False)


def bundle(items, force=False):
    if not items:
        raise InputError("No images found.")
    if len(items) == 1 and not force:
        return items[0][1]
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as z:
        for name, b in items:
            z.writestr(name, b)
    return output.getvalue()


def office_input():
    # Text and table import, without running macros or resolving external links.
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        if (
            len(z.infolist()) > 10000
            or sum(i.file_size for i in z.infolist()) > 150000000
        ):
            raise InputError("Office archive too large.")
    out = fitz.open()

    def write(lines, landscape=False):
        w, h = (842, 595) if landscape else (595, 842)
        page = out.new_page(width=w, height=h)
        y = 46
        for text in lines:
            for line in textwrap.wrap(text, width=int((w - 75) / 6.1)) or [""]:
                if y > h - 35:
                    page = out.new_page(width=w, height=h)
                    y = 46
                page.insert_text((38, y), line, fontsize=10, fontname="cour")
                y += 15

    if op == "docx-in":
        import docx

        doc = docx.Document(io.BytesIO(raw))
        lines = [p.text for p in doc.paragraphs] + [
            " | ".join(c.text for c in r.cells)
            for table in doc.tables
            for r in table.rows
        ]
        if any(lines) or not doc.inline_shapes:
            write(lines)
        for shape in doc.inline_shapes:
            refs = shape._inline.xpath(".//a:blip/@r:embed")
            if refs:
                blob = doc.part.related_parts[refs[0]].blob
                page = out.new_page(
                    width=max(1, shape.width / 12700),
                    height=max(1, shape.height / 12700),
                )
                page.insert_image(page.rect, stream=blob)
    if op == "xlsx-in":
        import openpyxl

        for ws in openpyxl.load_workbook(
            io.BytesIO(raw), data_only=True, read_only=True, keep_links=False
        ):
            if (ws.max_row or 0) * (ws.max_column or 0) > 1000000:
                raise InputError("Sheet too large.")
            write(
                [ws.title]
                + [
                    " | ".join(str(v) if v is not None else "" for v in row)
                    for row in ws.values
                ],
                True,
            )
    if op == "pptx-in":
        from pptx import Presentation

        prs = Presentation(io.BytesIO(raw))
        for slide in prs.slides:
            w = 842
            page = out.new_page(width=w, height=w * prs.slide_height / prs.slide_width)
            for shape in slide.shapes:
                k = w / prs.slide_width
                rect = fitz.Rect(
                    shape.left * k,
                    shape.top * k,
                    (shape.left + shape.width) * k,
                    (shape.top + shape.height) * k,
                )
                if shape.shape_type == 13:
                    page.insert_image(rect, stream=shape.image.blob)
                elif shape.has_text_frame and shape.text:
                    for size in range(22, 4, -1):
                        if page.insert_textbox(rect, shape.text, fontsize=size) >= 0:
                            break
                elif shape.has_table:
                    page.insert_textbox(
                        rect,
                        "\n".join(
                            " | ".join(c.text for c in r.cells)
                            for r in shape.table.rows
                        ),
                        fontsize=9,
                    )
    return out.tobytes(deflate=True)


def convert(doc):
    output = io.BytesIO()
    if op == "txt":
        return "\n\n".join(p.get_text(sort=True) for p in doc).encode()
    if op == "html":
        import base64

        return (
            "<!DOCTYPE html><meta charset=utf-8><title>Document</title>"
            + "".join(
                '<img style="display:block;max-width:100%;break-after:page" alt="Page '
                + str(p.number + 1)
                + '" src="data:image/png;base64,'
                + base64.b64encode(render(p).tobytes("png")).decode()
                + '">'
                for p in doc
            )
        ).encode()
    if op in ["webp", "tiff", "bmp", "svg"]:
        return bundle(
            [(f"page-{i + 1}.{op}", encode_page(p)) for i, p in enumerate(doc)]
        )
    if op in ["png", "jpg"]:
        return bundle(
            [
                (f"page-{i + 1}.{op}", render(p).tobytes(op, jpg_quality=quality))
                for i, p in enumerate(doc)
            ]
        )
    if op == "images":
        images = []
        for i, p in enumerate(doc):
            for j, img in enumerate(
                p.get_text("dict", flags=fitz.TEXT_PRESERVE_IMAGES)["blocks"]
            ):
                if img["type"] == 1:
                    images.append((f"page-{i + 1}-{j + 1}." + img["ext"], img["image"]))
        return bundle(images, True)
    if op == "xlsx":
        import xlsxwriter

        book = xlsxwriter.Workbook(
            output,
            {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False},
        )
        for i, p in enumerate(doc):
            ws = book.add_worksheet("Page " + str(i + 1))
            ws.set_column(0, 15, 22)
            tables = p.find_tables().tables
            if tables:
                row = 0
                for table in tables:
                    for values in table.extract():
                        ws.write_row(row, 0, values)
                        row += 1
                    row += 1
            else:
                for j, line in enumerate(p.get_text(sort=True).splitlines()):
                    ws.write_string(j, 0, line)
        book.close()
    elif op == "docx":
        from docx import Document
        from docx.shared import Pt

        word = Document()
        for i, p in enumerate(doc):
            if o.get("editable"):
                if i:
                    word.add_page_break()
                word.add_paragraph(p.get_text(sort=True))
                continue
            sec = word.add_section() if i else word.sections[0]
            sec.page_width = Pt(p.rect.width)
            sec.page_height = Pt(p.rect.height)
            sec.left_margin = sec.right_margin = sec.top_margin = sec.bottom_margin = (
                Pt(0)
            )
            para = word.add_paragraph()
            para.paragraph_format.space_after = Pt(0)
            para.add_run().add_picture(
                io.BytesIO(render(p).tobytes("jpg", jpg_quality=quality)),
                width=Pt(p.rect.width * 0.98),
            )
        word.save(output)
    elif op == "pptx":
        from pptx import Presentation

        prs = Presentation()
        for p in doc:
            slide = prs.slides.add_slide(prs.slide_layouts[6])
            k = min(prs.slide_width / p.rect.width, prs.slide_height / p.rect.height)
            w, h = int(k * p.rect.width), int(k * p.rect.height)
            slide.shapes.add_picture(
                io.BytesIO(render(p).tobytes("jpg", jpg_quality=quality)),
                (prs.slide_width - w) // 2,
                (prs.slide_height - h) // 2,
                w,
                h,
            )
        prs.save(output)
    else:
        raise InputError("Unknown conversion.")
    return output.getvalue()


def auto_filter(img, gray):
    """Correct uneven paper lighting and gently stretch low-contrast photos."""
    import cv2 as cv, numpy as np

    step = max(1, math.ceil(max(gray.shape) / 600))
    sample = img[::step, ::step]
    light = gray[::step, ::step]
    low, high = np.percentile(light, [1, 99])
    neutral = np.ptp(sample, axis=2) <= 24
    if np.mean(neutral & (light > 140)) > 0.60:
        # Only lift shaded paper. Limit gain over dark graphics and photos.
        if np.mean(neutral & (light >= 248)) > 0.95:
            return img
        paper = cv.GaussianBlur(cv.dilate(light, np.ones((13, 13), np.uint8)), (31, 31), 0)
        divisor = cv.resize(np.clip(paper, 182, 250), gray.shape[::-1])
        return cv.divide(img, cv.cvtColor(divisor, cv.COLOR_GRAY2RGB), scale=250)
    if high - low < 12:
        return img
    # Restrict black/white point shifts to avoid clipping saturated colors.
    black = min(12, max(0, low - 5))
    white = max(230, min(255, high + 5))
    levels = (np.arange(256) - black) * 255 / (white - black)
    return cv.LUT(img, np.clip(np.rint(levels), 0, 255).astype(np.uint8))


def raster(doc):
    import cv2 as cv, numpy as np

    out = fitz.open()
    for p in doc:
        pix = render(p)
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(
            pix.height, pix.width, 3
        )
        gray = cv.cvtColor(img, cv.COLOR_RGB2GRAY)
        if op == "scan":
            # Detect on a bounded preview, then warp the full-resolution pixels.
            ratio = min(1, 1200 / max(gray.shape))
            small = cv.resize(
                gray,
                (max(1, round(pix.width * ratio)), max(1, round(pix.height * ratio))),
                interpolation=cv.INTER_AREA,
            )
            blurred = cv.GaussianBlur(small, (5, 5), 0)
            src = None
            best = 0
            for lo, hi in [(40, 135), (9, 25)]:
                edges = cv.Canny(blurred, lo, hi, L2gradient=True)
                closed = cv.morphologyEx(
                    edges, cv.MORPH_CLOSE, np.ones((5, 5), np.uint8)
                )
                contours, _ = cv.findContours(
                    closed, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE
                )
                for cnt in sorted(contours, key=cv.contourArea, reverse=True)[:32]:
                    if cv.contourArea(cnt) < small.size * 0.08:
                        break
                    hull = cv.convexHull(cnt)
                    poly = cv.approxPolyDP(hull, 0.018 * cv.arcLength(hull, True), True)
                    if len(poly) != 4:
                        continue
                    area = cv.contourArea(poly)
                    if area <= best or area > small.size * 0.985:
                        continue
                    pts = poly.reshape(4, 2).astype("float32")
                    if cv.contourArea(poly, oriented=True) < 0:
                        pts = pts[::-1]
                    pts = np.roll(pts, -pts.sum(axis=1).argmin(), axis=0)
                    lengths = np.linalg.norm(np.roll(pts, -1, axis=0) - pts, axis=1)
                    if lengths.min() < min(small.shape) * 0.09:
                        continue
                    # Every proposed side needs sustained support in the edge map.
                    near = cv.dilate(edges, None, iterations=4)
                    samples = (
                        np.linspace(pts, np.roll(pts, -1, axis=0), 48)
                        .round()
                        .astype(int)
                    )
                    support = (near[samples[:, :, 1], samples[:, :, 0]] > 0).mean(
                        axis=0
                    )
                    if support.min() < 0.65:
                        continue
                    best = area
                    src = pts * np.float32(
                        [pix.width / small.shape[1], pix.height / small.shape[0]]
                    )
            if src is not None:
                dst = np.float32(
                    [
                        [0, 0],
                        [pix.width - 1, 0],
                        [pix.width - 1, pix.height - 1],
                        [0, pix.height - 1],
                    ]
                )
                img = cv.warpPerspective(
                    img, cv.getPerspectiveTransform(src, dst), (pix.width, pix.height)
                )
            else:
                lines = cv.HoughLinesP(
                    edges,
                    1,
                    np.pi / 1800,
                    70,
                    minLineLength=small.shape[1] * 0.1,
                    maxLineGap=20,
                )
                angles = (
                    []
                    if lines is None
                    else [
                        math.degrees(math.atan2(y2 - y1, x2 - x1))
                        for x1, y1, x2, y2 in lines.reshape(-1, 4)
                        if abs(y2 - y1) < abs(x2 - x1) * 0.35
                    ]
                )
                if not angles:
                    raise InputError(
                        "No paper outline or straight lines found on page "
                        + str(p.number + 1)
                    )
                img = cv.warpAffine(
                    img,
                    cv.getRotationMatrix2D(
                        (pix.width / 2, pix.height / 2), float(np.median(angles)), 1
                    ),
                    (pix.width, pix.height),
                    borderValue=(255, 255, 255),
                )
        elif op == "filters":
            mode = o["mode"]
            if mode == "Clear text":
                # Work on luminance and keep the original color differences.
                # Limit the gain near high-contrast strokes and flat paper.
                sigma = max(0.75, min(2.4, dpi / 125))
                base = cv.GaussianBlur(gray, (0, 0), sigma)
                neighborhood = cv.GaussianBlur(gray, (0, 0), sigma * 4)
                detail = cv.subtract(gray, base, dtype=cv.CV_16S)
                ink = cv.subtract(neighborhood, gray)
                detail[np.abs(detail) < 3] = 0
                delta = np.clip(detail, -26, 10) - np.minimum(ink // 2, 32)
                img = img.copy()
                for channel in range(3):
                    img[:, :, channel] = cv.add(img[:, :, channel], delta, dtype=cv.CV_8U)
            if mode == "Auto":
                img = auto_filter(img, gray)
            if mode == "Enhanced":
                lab = cv.cvtColor(img, cv.COLOR_RGB2LAB)
                lab[:, :, 0] = cv.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(
                    lab[:, :, 0]
                )
                img = cv.cvtColor(lab, cv.COLOR_LAB2RGB)
            if mode == "Denoise":
                img = cv.medianBlur(img, 3)
            if mode == "Whiten":
                # Lift the brighter portion of the tonal range without clipping dark ink.
                levels = np.arange(256, dtype=np.float32)
                lut = np.clip(
                    levels + np.maximum(levels - 125, 0) * 0.47, 0, 255
                ).astype(np.uint8)
                img = cv.LUT(img, lut)
            if mode == "Reduce shadows":
                # Estimate slow lighting changes from a reduced paper luminance map.
                k = min(1, 600 / max(gray.shape))
                small = cv.resize(
                    gray,
                    (
                        max(1, round(gray.shape[1] * k)),
                        max(1, round(gray.shape[0] * k)),
                    ),
                    interpolation=cv.INTER_AREA,
                )
                background = cv.GaussianBlur(
                    cv.dilate(small, np.ones((13, 13), np.uint8)), (31, 31), 0
                )
                background = cv.resize(background, (pix.width, pix.height))
                img = cv.divide(
                    img,
                    cv.cvtColor(np.maximum(background, 50), cv.COLOR_GRAY2RGB),
                    scale=255,
                )
            if mode == "Grayscale":
                img = gray
            if mode == "Black and white":
                img = cv.adaptiveThreshold(
                    gray, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY, 35, 10
                )
            if mode == "Invert":
                img = 255 - img
            if mode == "Sharpen":
                img = cv.addWeighted(img, 1.7, cv.GaussianBlur(img, (0, 0), 2), -0.7, 0)
            sat = o.get("saturation", 1)
            if img.ndim == 3 and sat != 1:
                base = cv.cvtColor(
                    cv.cvtColor(img, cv.COLOR_RGB2GRAY), cv.COLOR_GRAY2RGB
                )
                img = cv.addWeighted(img, sat, base, 1 - sat, 0)
            sharp = o.get("sharpness", 0)
            if sharp:
                img = cv.addWeighted(
                    img, 1 + sharp, cv.GaussianBlur(img, (0, 0), 1.4), -sharp, 0
                )
            levels = np.arange(256, dtype=np.float32)
            img = cv.LUT(
                img,
                np.clip(levels * o["contrast"] + o["brightness"], 0, 255).astype(
                    "uint8"
                ),
            )
        if img.ndim == 3:
            img = cv.cvtColor(img, cv.COLOR_RGB2BGR)
        stream = cv.imencode(
            ".jpg" if op == "compress" else ".png",
            img,
            [cv.IMWRITE_JPEG_QUALITY, quality] if op == "compress" else [],
        )[1].tobytes()
        page = out.new_page(width=p.rect.width, height=p.rect.height)
        page.insert_image(page.rect, stream=stream, keep_proportion=False)
    return out.tobytes(garbage=4, deflate=True)


def run():
    validate()
    if op in ["webp-in", "tiff-in", "bmp-in"]:
        return from_image()
    if op in ["docx-in", "xlsx-in", "pptx-in"]:
        return office_input()
    if op == "protect":
        if not o.get("password"):
            raise InputError("Enter a password.")
        return clean(raw, o["password"])
    if op in ["unlock", "clean", "repair"]:
        return clean(raw)
    doc = fitz.open(stream=raw, filetype="pdf")
    if doc.page_count > 2500:
        raise InputError("Select up to 2500 pages per job.")
    if op in (
        "jpg",
        "png",
        "bmp",
        "webp",
        "tiff",
        "docx",
        "pptx",
        "html",
        "compress",
        "filters",
        "scan",
    ):
        if sum(p.rect.width * p.rect.height * (dpi / 72) ** 2 for p in doc) > 160000000:
            raise InputError("Reduce resolution or process fewer pages at once.")
    if doc.needs_pass:
        raise InputError("Password required")
    if op in ["filters", "scan", "compress"]:
        return raster(doc)
    if op == "flatten":
        doc.bake(annots=True, widgets=True)
        return doc.tobytes(garbage=4, deflate=True)
    if op in ["resize", "crop"]:
        out = fitz.open()
        doc.bake(annots=True, widgets=True)
        for p in doc:
            p.remove_rotation()
            rect = p.rect
            if op == "crop":
                l, t, r, b = o["crop"]
                clip = fitz.Rect(
                    rect.width * l / 100,
                    rect.height * t / 100,
                    rect.width * (1 - r / 100),
                    rect.height * (1 - b / 100),
                )
                w, h = clip.width, clip.height
            else:
                clip = rect
                w, h = o["size"]
            page = out.new_page(width=w, height=h)
            if p.get_contents():
                page.show_pdf_page(page.rect, doc, p.number, clip=clip)
        return out.tobytes(garbage=4, deflate=True)
    return convert(doc)


try:
    sys.stdout.buffer.write(run())
except q.PasswordError:
    sys.exit("FOLIO: Incorrect password.")
except InputError as error:
    sys.exit("FOLIO: " + str(error))
except Exception:
    sys.exit("FOLIO: Could not process this file. Check its format and settings.")
