"""Upload validation, text extraction and report export."""
import base64
import csv
import io
import os
import re
import zipfile
from xml.sax.saxutils import escape

MAX_BYTES = 10_000_000
MAX_TEXT = 200_000
TYPES = {".pdf": "pdf", ".docx": "docx", ".txt": "text", ".md": "text", ".csv": "csv", ".xlsx": "xlsx",
         ".jpg": "image", ".jpeg": "image", ".png": "image",
         ".mp3": "audio", ".wav": "audio", ".m4a": "audio", ".mp4": "video", ".webm": "video"}


class FileError(Exception):
    pass


def check(name: str, data: bytes) -> str:
    kind = TYPES.get(os.path.splitext(name.lower())[1])
    if not kind:
        raise FileError("That file type is not supported")
    if not data:
        raise FileError("The file is empty")
    if len(data) > MAX_BYTES:
        raise FileError("Files must be 10 MB or smaller")
    magic = {"pdf": [b"%PDF"], "docx": [b"PK"], "xlsx": [b"PK"], "image": [b"\x89PNG", b"\xff\xd8\xff"]}
    if kind in magic and not any(data.startswith(m) for m in magic[kind]):
        raise FileError("The file contents do not match its extension")
    if kind in ("docx", "xlsx"):
        try:
            total = sum(i.file_size for i in zipfile.ZipFile(io.BytesIO(data)).infolist())
        except zipfile.BadZipFile as exc:
            raise FileError("The file is damaged") from exc
        if total > 80_000_000:
            raise FileError("The file expands to more than allowed")
    return kind


def safe_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._ -]", "_", os.path.basename(name))[-120:] or "file"


def extract(kind: str, data: bytes) -> str:
    """Text for text-like files. Images, audio and video are handled by models."""
    try:
        if kind == "pdf":
            from pypdf import PdfReader
            text = "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages[:300])
        elif kind == "docx":
            from docx import Document
            doc = Document(io.BytesIO(data))
            text = "\n".join([p.text for p in doc.paragraphs] +
                             [" | ".join(c.text for c in r.cells) for t in doc.tables for r in t.rows])
        elif kind == "xlsx":
            from openpyxl import load_workbook
            book = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            parts, size = [], 0
            for sheet in book:
                parts.append(f"## Sheet: {sheet.title}")
                for row in sheet.iter_rows(values_only=True):
                    parts.append(",".join("" if v is None else str(v) for v in row))
                    size += len(parts[-1])
                    if size > MAX_TEXT:
                        break
            text = "\n".join(parts)
        elif kind in ("text", "csv"):
            text = data.decode("utf-8-sig", errors="replace")
        else:
            return ""
    except Exception as exc:  # parsers raise many types on damaged input
        raise FileError("The file could not be read") from exc
    text = text.replace("\x00", "")[:MAX_TEXT]
    if not text.strip():
        raise FileError("No text was found (scanned PDFs need OCR, which is not included)")
    return text


def table_profile(text: str) -> str:
    """Exact statistics computed in code, so the analyst model does not do arithmetic by eye."""
    rows = list(csv.reader(io.StringIO(text)))
    if len(rows) < 2:
        return ""
    head, body = rows[0], [r for r in rows[1:] if r and not r[0].startswith("## ")]
    lines = [f"Rows: {len(body)}"]
    for i, column in enumerate(head[:40]):
        values = []
        for row in body:
            try:
                values.append(float(row[i].replace(",", "")))
            except (ValueError, IndexError):
                pass
        if values and len(values) >= len(body) * 0.8:
            lines.append(f"{column}: count={len(values)} sum={sum(values):g} "
                         f"mean={sum(values) / len(values):g} min={min(values):g} max={max(values):g}")
    return "\n".join(lines)


def data_url(name: str, data: bytes) -> str:
    mime = "image/png" if data.startswith(b"\x89PNG") else "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def chunks(text: str, size=1200, overlap=150):
    return [text[i:i + size] for i in range(0, len(text), size - overlap)][:150]


def _clean(line):
    line = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", line)
    return re.sub(r"\*\*|`", "", line)


def to_docx(title: str, markdown: str) -> bytes:
    from docx import Document
    doc = Document()
    doc.add_heading(_clean(title)[:200], 0)
    for line in map(_clean, markdown.splitlines()):
        heading = re.match(r"(#{1,4})\s+(.*)", line)
        if heading:
            doc.add_heading(heading[2], len(heading[1]))
        elif line.lstrip().startswith(("- ", "* ")):
            doc.add_paragraph(line.lstrip()[2:], style="List Bullet")
        elif line.strip():
            doc.add_paragraph(line)
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def to_pdf(title: str, markdown: str) -> bytes:
    """Latin text only with the built-in fonts; DOCX keeps every script."""
    from reportlab.lib.styles import getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer
    styles = getSampleStyleSheet()
    story = [Paragraph(escape(_clean(title)[:200]), styles["Title"])]
    for line in map(_clean, markdown.splitlines()):
        heading = re.match(r"(#{1,4})\s+(.*)", line)
        if heading:
            story.append(Paragraph(escape(heading[2]), styles[f"Heading{len(heading[1])}"]))
        elif line.strip():
            story.append(Paragraph(escape(line), styles["BodyText"]))
        else:
            story.append(Spacer(1, 6))
    out = io.BytesIO()
    SimpleDocTemplate(out, title=title[:100], author="Vision by AIOWtech").build(story)
    return out.getvalue()
