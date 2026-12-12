from io import BytesIO

import pytest
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from library_ml.config import MODEL_REVISION, Settings


@pytest.fixture
def settings():
    return Settings(
        target="", bind="127.0.0.1:0", token="test-token", tls=False,
        model="BAAI/bge-m3", revision=MODEL_REVISION, device="cpu",
        batch_size=4, max_tokens=1024, timeout=5,
    )


@pytest.fixture
def pdf_bytes():
    writer = PdfWriter()
    font = DictionaryObject({
        NameObject("/Type"): NameObject("/Font"),
        NameObject("/Subtype"): NameObject("/Type1"),
        NameObject("/BaseFont"): NameObject("/Helvetica"),
    })
    for text in ("PostgreSQL indexing and vector search", "A second page about libraries"):
        page = writer.add_blank_page(width=612, height=792)
        page[NameObject("/Resources")] = DictionaryObject({
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): font}),
        })
        stream = DecodedStreamObject()
        stream.set_data(f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode())
        page[NameObject("/Contents")] = stream
    output = BytesIO()
    writer.write(output)
    return output.getvalue()
