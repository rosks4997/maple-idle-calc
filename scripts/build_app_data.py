"""docs/ 의 공식·공개 자료 → 앱용 JSON(src/data/). usage: python scripts/build_app_data.py

- relics.json: 유물 39종 각성별 보유·장착 효과 (공식 유상 상품 안내)
- relic-potential.json: 유물 잠재 옵션 슬롯별 후보·확률 (NEXON NOW)
- companions.json: 동료 69종 레벨별 장착·보유 효과 (mapleidleindex 공개 데이터)
"""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "data"


def relics():
    items = json.loads((ROOT / "docs/official/raw/paid-product.json").read_text(encoding="utf-8"))["paidProductList"]
    out = []
    for a in items:
        if a["categoryName"] != "유물":
            continue
        text = a["textContent"].split("\n", 1)[1]  # 머리글 제거
        awakenings = []
        # 각 행: "N각\t보유효과\t장착효과(여러 줄 가능)"
        for m in re.finditer(r"^(\d+)각\t([^\t\n]*)\t?(.*?)(?=^\d+각\t|\Z)", text, re.S | re.M):
            equip = " ".join(line.strip() for line in m.group(3).splitlines() if line.strip())
            awakenings.append({"owned": m.group(2).strip(), "equip": equip})
        assert awakenings and all(a["owned"] for a in awakenings), a["title"]
        out.append({"id": a["title"].strip(), "name": a["title"].strip(), "grade": a["subCategoryName"], "awakenings": awakenings})
    assert len(out) == 39, len(out)
    return out


def relic_potential():
    md = (ROOT / "docs/now/육성-유물_잠재_옵션_변환.md").read_text(encoding="utf-8")
    slots = []
    for block in re.split(r"^### \d+번 슬롯\s*$", md, flags=re.M)[1:]:
        rows = re.findall(r"^\| (.+?) (-?[\d.]+)(%?) \| ([\d.]+)% \|$", block, re.M)
        slots.append([{"stat": s, "value": float(v), "unit": u, "prob": float(p)} for s, v, u, p in rows])
    assert len(slots) == 3 and all(slots), [len(s) for s in slots]
    return {"slots": slots}


def companions():
    d = json.loads((ROOT / "docs/companion/companion-information.json").read_text(encoding="utf-8"))
    labels = {k: v["label"]["ko"] for k, v in d["stats"].items()}
    units = {k: (v["unit"], v["divisor"]) for k, v in d["stats"].items()}
    grades = {g["id"]: g["label"]["ko"] for g in d["grades"]}

    def effects(lst):
        return [{"stat": labels[e["stat"]], "unit": units[e["stat"]][0],
                 "values": e["values"]} for e in lst]  # 원본이 이미 화면 단위 (divisor로 또 나누면 % 스탯이 10배 작아짐)

    return [{"id": c["id"], "name": c["name"]["ko"], "grade": grades[c["grade"]], "job": c["job"], "maxLevel": c["maxLevel"],
             "equipped": effects(c["equipped"]), "owned": effects(c["owned"])} for c in d["companions"]]


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, data in [("relics", relics()), ("relic-potential", relic_potential()), ("companions", companions())]:
        (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        print(name, len(data) if isinstance(data, list) else {k: [len(s) for s in v] for k, v in data.items()})
