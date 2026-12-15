"""NEXON NOW(메이플 키우기 확률 안내) 데이터를 받아 docs/now/ 에 저장.

usage: python scripts/fetch_now.py
raw JSON은 docs/now/raw/ (있으면 재사용, 새로 받으려면 지울 것), 마크다운은 docs/now/*.md
"""
import hashlib, json, subprocess, time, urllib.parse
from pathlib import Path

API = "https://orng-api.nexon.com/api/services/maplestoryidle"
OUT = Path(__file__).resolve().parent.parent / "docs" / "now"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
SKIP = {"이벤트", "핫딜 상품 장비", "치장"}  # 계산기와 무관


def get(path):
    f = OUT / "raw" / (hashlib.md5(path.encode()).hexdigest()[:16] + ".json")
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))["data"]
    # ponytail: Origin/Referer/전체 UA 없으면 403. 연속 요청 차단 대비로 천천히.
    out = subprocess.run(["curl", "-sf", "--retry", "3", "--retry-all-errors", "--retry-delay", "10",
                          "-A", UA, "-H", "Origin: https://now.nexon.com", "-H", "Referer: https://now.nexon.com/",
                          "-H", "Accept: application/json", API + path], capture_output=True, check=True).stdout
    time.sleep(1)
    obj = json.loads(out.decode("utf-8"))
    if obj.get("code") != 0:
        raise RuntimeError(f"{path}: {obj}")
    f.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
    return obj["data"]


def table(rows):
    """probs 응답 → '### 확률표 이름' + 결과|설정 확률 표."""
    if not rows:
        return "(없음)\n"
    lines = [f"### {rows[0]['probtable_name'].strip()}\n", "| 결과 | 설정 확률 |", "|---|---|"]
    lines += [f"| {r['trialresult_name']} | {r['prob']} |" for r in rows]
    return "\n".join(lines) + "\n"


def main():
    (OUT / "raw").mkdir(parents=True, exist_ok=True)
    for cat in get("/menus"):
        if cat["title"] in SKIP:
            continue
        for pg in cat["children"]:
            if not pg.get("isPage"):
                continue
            first = get(f"/pages/{pg['uuid']}")
            md = [f"# {cat['title']} > {pg['title']}\n\n출처: https://now.nexon.com/service/maplestoryidle?page={pg['uuid']}\n"]
            for sub in first["subPageSummaryList"] or [{"uuid": None, "description": ""}]:
                sp = first if sub["uuid"] is None else get(f"/pages/{pg['uuid']}?subPageUuid={sub['uuid']}")
                sp = sp["selectedSubPage"]
                md.append(f"\n## {sub['description']}\n")
                for para in sp["paragraphs"]:
                    at = para.get("autoTable")
                    if not at:
                        continue
                    for u in at["usedProbtables"]:
                        rows = get(f"/pages/{pg['uuid']}/sub-pages/{sp['uuid']}/paragraphs/{para['uuid']}/probs?"
                                   + urllib.parse.urlencode(u))
                        md.append(table(rows["probs"]))
            name = f"{cat['title']}-{pg['title']}".replace("/", "_").replace(" ", "_")
            (OUT / f"{name}.md").write_text("\n".join(md), encoding="utf-8")
            print("ok", name)


if __name__ == "__main__":
    main()
