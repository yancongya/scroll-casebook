"""Resolve a CJK-capable font for offline study renders without a system Noto install."""
import os
from pathlib import Path

from PIL import ImageFont


_REGULAR = Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")
_BOLD = _REGULAR.with_name("NotoSansCJK-Bold.ttc")


def font(size, bold=False):
    candidates = []
    configured = os.environ.get("MEDIA_STEWARD_FONT")
    if configured:
        candidates.append(Path(configured))
    candidates.extend((
        _BOLD if bold else _REGULAR,
        Path("C:/Windows/Fonts/msyh.ttc"),
        Path("C:/Windows/Fonts/simhei.ttf"),
        Path("/System/Library/Fonts/PingFang.ttc"),
    ))
    for path in candidates:
        if path.is_file():
            return ImageFont.truetype(str(path), size, index=2 if "NotoSansCJK" in str(path) else 0)
    return ImageFont.load_default()
