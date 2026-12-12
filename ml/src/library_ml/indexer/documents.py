"""Text PDF parsing and token-aware chunks retaining their source page."""

from io import BytesIO
from pathlib import Path

from huggingface_hub import hf_hub_download
from pypdf import PdfReader
from tokenizers import Tokenizer


class UnsupportedDocument(ValueError):
    pass


def load_tokenizer(settings):
    local = Path(settings.model) / "tokenizer.json"
    path = str(local) if local.is_file() else hf_hub_download(
        settings.model, "tokenizer.json", revision=settings.revision,
    )
    tokenizer = Tokenizer.from_file(path)
    tokenizer.no_truncation()
    tokenizer.no_padding()
    return tokenizer


def extract_pages(data, max_pages=10000, max_chars=8_000_000):
    if not data.lstrip().startswith(b"%PDF-"):
        raise UnsupportedDocument("Only PDF is supported; EPUB needs a separate parser")
    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        raise UnsupportedDocument("Encrypted PDF is not supported")
    if len(reader.pages) > max_pages:
        raise UnsupportedDocument("PDF exceeds the page limit")
    pages = []
    size = 0
    for number, page in enumerate(reader.pages, start=1):
        text = (page.extract_text() or "").replace("\x00", "")
        size += len(text)
        if size > max_chars:
            raise UnsupportedDocument("PDF exceeds the extracted text limit")
        pages.append((number, text))
    if not any(text.strip() for _, text in pages):
        raise UnsupportedDocument("PDF has no text layer; OCR is required")
    return pages


def chunks(text, tokenizer, size=512, overlap=64):
    if size < 1 or not 0 <= overlap < size:
        raise ValueError("Chunk overlap must be smaller than chunk size")
    offsets = tokenizer.encode(text, add_special_tokens=False).offsets
    start = 0
    while start < len(offsets):
        end = min(start + size, len(offsets))
        value = text[offsets[start][0]:offsets[end - 1][1]].strip()
        if value:
            yield value
        if end == len(offsets):
            break
        start = end - overlap
