"""메이플키우기 공식 가이드(https://maplestoryidle.nexon.com/ko/guide) 데이터를 받아 docs/official/ 에 저장.

usage: python scripts/fetch_guide.py
raw JSON은 docs/official/raw/ (있으면 재사용), 읽기용 마크다운은 docs/official/*.md
"""
import json, re, subprocess, time
from html.parser import HTMLParser
from pathlib import Path

BASE = "https://maplestoryidle.nexon.com"
OUT = Path(__file__).resolve().parent.parent / "docs" / "official"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36"


def get(path, name):
    """raw/{name}.json 이 있으면 그걸 쓰고, 없으면 받아서 저장. 새로 받으려면 raw/ 를 지울 것."""
    f = OUT / "raw" / f"{name}.json"
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    # ponytail: urllib은 TLS 지문으로 403 당함 → curl. 연속 요청 시 한동안 403(WAF)이라 천천히.
    out = subprocess.run(["curl", "-sf", "--retry", "3", "--retry-all-errors", "--retry-delay", "10",
                          "-A", UA, BASE + path], capture_output=True, check=True).stdout
    time.sleep(3)
    obj = json.loads(out.decode("utf-8"))
    f.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
    return obj


class MD(HTMLParser):
    """HTML -> 대충 읽을 만한 마크다운. 표는 마크다운 표로."""

    def __init__(self):
        super().__init__()
        self.out, self.table, self.row, self.cell = [], None, None, None

    def emit(self, s):
        (self.cell if self.cell is not None else self.out).append(s)

    def handle_starttag(self, tag, a):
        a = dict(a)
        if tag in ("h1", "h2", "h3", "h4"):
            self.emit("\n\n" + "#" * (int(tag[1]) + 1) + " ")
        elif tag in ("p", "div"):
            self.emit("\n")
        elif tag == "br":
            self.emit(" " if self.cell is not None else "\n")
        elif tag == "li":
            self.emit("\n- ")
        elif tag == "img" and a.get("src"):
            self.emit(f"\n![]({a['src']})\n")
        elif tag == "table":
            self.table = []
        elif tag == "tr":
            self.row = []
        elif tag in ("td", "th"):
            self.cell = []
            self.span = int(a.get("colspan") or 1)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            txt = re.sub(r"\s+", " ", "".join(self.cell)).strip().replace("|", "\\|")
            self.row += [txt] + [""] * (self.span - 1)
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            t, self.table = self.table, None
            if t:
                n = max(map(len, t))
                t = [r + [""] * (n - len(r)) for r in t]
                lines = ["| " + " | ".join(t[0]) + " |", "|" + "---|" * n]
                lines += ["| " + " | ".join(r) + " |" for r in t[1:]]
                self.out.append("\n\n" + "\n".join(lines) + "\n\n")

    def handle_data(self, d):
        self.emit(d.replace("\xa0", " "))


def md(html):
    p = MD()
    p.feed(html or "")
    s = "".join(p.out)
    s = re.sub(r"[ \t]+\n", "\n", s)
    return re.sub(r"\n{3,}", "\n\n", s).strip() + "\n"


def main():
    (OUT / "raw").mkdir(parents=True, exist_ok=True)

    d = get("/ko/guide/data", "guide")
    s = [f"# 전투 시스템 안내\n\n최신화: {d.get('lastUpdated')}\n"]
    for g in d["battleGroups"]:
        s.append(f"\n# {g.get('title')}\n\n" + md(g.get("intro")))
        for sec in g.get("sections") or g.get("items") or []:
            s.append(f"\n## {sec.get('title', '')}\n\n" + md(sec.get("content") or sec.get("html") or ""))
    (OUT / "01-전투시스템.md").write_text("\n".join(s), encoding="utf-8")

    s = ["# 능력치 사전\n"]
    for it in d["statItems"]:
        s.append(f"\n## {it['title']}\n\n{it['someContent']}\n\n{it['textContent'].strip()}\n")
    (OUT / "02-능력치사전.md").write_text("\n".join(s), encoding="utf-8")

    cg = get("/ko/guide/data/content-guide", "content-guide")
    for i, a in enumerate(reversed(cg["contentGuideList"]), 1):
        art = get(f"/api/quickboard/article/{a['articleId']}", f"article-{a['articleId']}")
        (OUT / f"10-{i:02d}-{a['title'].replace('/', '_')}.md").write_text(
            f"# {a['title']}\n\n출처: {BASE}/ko/guide (콘텐츠 가이드, article {a['articleId']})\n\n" + md(art.get("content")),
            encoding="utf-8")

    pp = get("/ko/guide/data/paid-product", "paid-product")
    s = ["# 유상 상품 상세 안내\n"]
    for a in pp["paidProductList"]:
        cat = " > ".join(x for x in (a.get("categoryName"), a.get("subCategoryName"), a.get("category2Name")) if x)
        s.append(f"\n## [{cat}] {a['title']}\n\n{a['textContent'].strip()}\n")
    (OUT / "20-유상상품.md").write_text("\n".join(s), encoding="utf-8")


if __name__ == "__main__":
    main()
