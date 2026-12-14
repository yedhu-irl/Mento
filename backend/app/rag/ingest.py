import pymupdf


def extract_pages_from_bytes(filename: str, raw_bytes: bytes) -> list[tuple[int, str]]:
    """Extract (page_number, text) pairs from PDF or plain text/markdown files."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        doc = pymupdf.open(stream=raw_bytes, filetype="pdf")
        pages: list[tuple[int, str]] = []
        for idx, page in enumerate(doc, start=1):
            text = page.get_text("text").strip()
            if text:
                pages.append((idx, text))
        doc.close()
        return pages

    decoded = raw_bytes.decode("utf-8", errors="ignore").strip()
    return [(1, decoded)] if decoded else []


def chunk_pages(
    pages: list[tuple[int, str]],
    chunk_size: int = 550,
    overlap: int = 80,
) -> list[tuple[int, str]]:
    """Split page text into overlapping character chunks preserving page citations."""
    chunks: list[tuple[int, str]] = []
    for page_num, text in pages:
        cleaned = " ".join(text.split())
        if not cleaned:
            continue
        start = 0
        while start < len(cleaned):
            end = min(len(cleaned), start + chunk_size)
            chunks.append((page_num, cleaned[start:end]))
            if end == len(cleaned):
                break
            start = max(0, end - overlap)
    return chunks
