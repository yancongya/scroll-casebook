"""Typography for video names; this is ink, not an interactive link."""
import re

VIDEO_INK = "#973966"
VIDEO_RULE = "#CB719E"
QUOTED_TITLE = re.compile(r"《[^《》\n]+》")

def split_ink(rows, text, standalone=False):
    """Project title spans back onto the same line breaks as ordinary text."""
    spans = [(0,len(text))] if standalone else [m.span() for m in QUOTED_TITLE.finditer(text)]
    cursor = 0
    for row in rows:
        base = text.find(row,cursor) if row else cursor
        if base < 0:
            yield [(row,False)]
            continue
        cursor = base+len(row)
        marks = [(max(a-base,0),min(b-base,len(row))) for a,b in spans if b>base and a<cursor]
        start=0; result=[]
        for a,b in marks:
            if a>start:result.append((row[start:a],False))
            result.append((row[a:b],True))
            start=b
        if start<len(row):result.append((row[start:],False))
        yield result
