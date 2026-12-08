"""Rebuild web-src/fonts/noto-kr-*.woff with only the characters the site uses.

Run again after adding new Korean text:  python3 scripts/subset_fonts.py
Needs fontTools (pip install fonttools) and Noto Sans CJK (OFL) installed, e.g. the
Debian/Ubuntu package fonts-noto-cjk. Set NOTO_CJK_DIR if the .ttc files live elsewhere.
"""
import glob
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get("NOTO_CJK_DIR", "/usr/share/fonts/opentype/noto")
WEIGHTS = {"Regular": 400, "Medium": 500, "Bold": 700, "Black": 900}

text = ""
for pattern in ("web-src/**/*.ts", "web-src/**/*.tsx", "web-src/**/*.js", "web-src/**/*.html", "server/*.ts"):
    for path in glob.glob(os.path.join(ROOT, pattern), recursive=True):
        with open(path, encoding="utf-8") as f:
            text += f.read()
hangul = sorted({c for c in text if "가" <= c <= "힣" or "㄰" <= c <= "㆏"})
chars = "".join(hangul) + "".join(chr(i) for i in range(0x20, 0x7F)) + "·×←→◀▶…“”‘’–—•"
chars_file = os.path.join(ROOT, "web-src", "fonts", "chars.txt")
with open(chars_file, "w", encoding="utf-8") as f:
    f.write(chars)

for name, weight in WEIGHTS.items():
    ttc = os.path.join(SRC, f"NotoSansCJK-{name}.ttc")
    out = os.path.join(ROOT, "web-src", "fonts", f"noto-kr-{weight}.woff")
    # face 1 in each Noto Sans CJK .ttc is the Korean one (Noto Sans CJK KR)
    subprocess.run([sys.executable, "-m", "fontTools.subset", ttc, "--font-number=1", f"--text-file={chars_file}",
                    "--flavor=woff", "--layout-features=kern,liga,calt,ccmp,locl,mark,mkmk,palt",
                    "--no-hinting", "--desubroutinize", f"--output-file={out}"], check=True)
    print(out, os.path.getsize(out))
print(len(hangul), "Hangul syllables")
