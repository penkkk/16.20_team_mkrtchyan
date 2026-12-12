from io import BytesIO

import pytest
from pypdf import PdfWriter
from tokenizers import Tokenizer, models, pre_tokenizers

from library_ml.indexer.documents import UnsupportedDocument, chunks, extract_pages


def test_pdf_preserves_pages(pdf_bytes):
    pages = extract_pages(pdf_bytes)
    assert [number for number, _ in pages] == [1, 2]
    assert "PostgreSQL" in pages[0][1]
    assert "second page" in pages[1][1]


def test_scans_require_ocr():
    writer = PdfWriter()
    writer.add_blank_page(width=10, height=10)
    output = BytesIO()
    writer.write(output)
    with pytest.raises(UnsupportedDocument, match="OCR"):
        extract_pages(output.getvalue())


def test_epub_is_not_silently_indexed_as_pdf():
    with pytest.raises(UnsupportedDocument, match="EPUB"):
        extract_pages(b"PK fake epub")


def test_chunk_token_budget_overlap_and_original_text():
    words = "one two three four five six seven".split()
    tokenizer = Tokenizer(models.WordLevel({word: index for index, word in enumerate(words)}))
    tokenizer.pre_tokenizer = pre_tokenizers.Whitespace()
    assert list(chunks(" ".join(words), tokenizer, size=3, overlap=1)) == [
        "one two three", "three four five", "five six seven",
    ]
    with pytest.raises(ValueError):
        list(chunks("one", tokenizer, size=3, overlap=3))
