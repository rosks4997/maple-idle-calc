"""Read local MapleIdleRPG indexes, animation timings and constants with UnityPy."""

import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import struct

import UnityPy


VIPER = Path(__file__).resolve().parents[1] / "docs" / "viper"
CONSTANTS = {
    "BattleConstant": ("MinimumReduceCoolTimeMs", "RatioReduceCoolTimeMs",
                       "AppliedRatioReduceCoolTimeMs", "ChainedPercentageAccumRatio2"),
    "CreatureActionEvent": ("Fps",),
    "IHeroSkillEnhance": ("DefaultLevel", "DefaultSkillLevel"),
    "IHeroSkillSlot": ("SlotCountPerPage", "MaxSlotPage", "MaxSlotCount"),
    "IHeroPowerAbilitySlot": ("MaxOptionCount",),
    "IGearEquipAbilityModel": ("MaxAbilityOptionCount",),
    "IArtifactEquip": ("MaxSlotCount",),
    "IArtifactHiddenForce": ("MaxLockedSlotCount",),
    "JobType": ("Viper",),
}


def small_int(data, offset):
    """IL2CPP compressed signed integers for the selected small constants."""
    first = data[offset]
    if first < 0x80:
        value = first
    elif first < 0xC0:
        value = ((first & 0x3F) << 8) | data[offset + 1]
    else:
        raise ValueError("Unexpected constant encoding")
    return (value >> 1) ^ -(value & 1)


def read_constants(path):
    data = path.read_bytes()
    header = struct.unpack_from("<42I", data)
    if header[:2] != (0xFAB11BAF, 31) or header[41] % 88:
        raise ValueError("Expected Unity IL2CPP metadata v31 with 88-byte type definitions")

    def name(index):
        start = header[6] + index
        return data[start:data.index(0, start, header[6] + header[7])].decode()

    # v31 header pairs point to strings, field defaults, values, fields and types.
    defaults = {field: offset for field, _, offset in struct.iter_unpack(
        "<iii", data[header[16]:header[16] + header[17]]) if offset >= 0}
    result = {}
    for pos in range(header[40], header[40] + header[41], 88):
        type_id, ns_id, start, count = struct.unpack_from("<II24xi32xH", data, pos)
        cls = name(type_id)
        if cls not in CONSTANTS:
            continue
        if name(ns_id) != ("C1Client" if cls == "CreatureActionEvent" else "C1Shared"):
            continue
        fields = {name(struct.unpack_from("<I", data, header[24] + i * 12)[0]): i
                  for i in range(start, start + count)}
        result[cls] = {key: small_int(data, header[18] + defaults[fields[key]])
                       for key in CONSTANTS[cls]}
    if result.keys() != CONSTANTS.keys():
        raise ValueError(f"Missing types: {CONSTANTS.keys() - result.keys()}")
    return result


def check_potentials(keys, groups):
    """Compare row counts only. Grade labels and slot numbering come from the local guide."""
    source = VIPER.parent / "now" / "장비_슬롯_강화-잠재_옵션_변경.md"
    if not source.exists():
        return None
    parts = {
        "Cap": "모자", "Clothes": "상의", "Pants": "하의", "Glove": "장갑", "Shoes": "신발",
        "Cape": "망토", "Shoulder": "어깨장식", "Ring": "반지", "Ring2": "반지2",
        "Pendant": "목걸이", "Belt": "벨트", "BrowAccessory": "얼굴 장식",
        "EyeAccessory": "눈 장식", "EarAccessory": "귀고리", "Pocket": "포켓",
    }
    grades = ("노말", "레어", "에픽", "유니크", "레전드리", "미스틱")
    labels = {f"Grade{i}": name for i, name in enumerate(grades, 1)}
    expected = {}
    for k, group in zip(keys, groups, strict=True):
        title = f"{labels[k['Item3']]} 등급 {parts[k['Item1']]} [{k.get('Item2', 0) + 1}번 슬롯]"
        expected[title] = len(json.loads(group))
    cached = {}
    for section in source.read_text(encoding="utf-8").split("\n### ")[1:]:
        title, body = section.split("\n", 1)
        cached[title.strip()] = sum(line.startswith("| ") and line.endswith("% |")
                                    for line in body.splitlines())
    return {"source": source.name, "groups": len(cached), "rows": sum(cached.values()),
            "rowCountDifferences": sorted(k for k in expected.keys() | cached.keys()
                                          if expected.get(k) != cached.get(k))}


def inspect(root, reference):
    game = root / "MapleIdleRPG_Data"
    assets = root / "AssetPackages"
    settings = UnityPy.load(str(game / "globalgamemanagers"))
    version = next(x.read().bundleVersion for x in settings.objects if x.type.name == "PlayerSettings")
    constants = read_constants(game / "il2cpp_data/Metadata/global-metadata.dat")
    bundle = (assets / "table/tables_assets_all.bundle").read_bytes()
    env = UnityPy.load(bundle)
    index = {}
    chunks = Counter()
    headers = Counter()
    for path, obj in env.container.items():
        if "/Tables/Optimized/" not in path:
            continue
        table, suffix = path.rsplit("/", 1)[1].split(".", 1)
        if suffix.endswith(".lz4.bytes"):
            chunks[table] += 1
            raw = obj.read().m_Script.encode("utf-8", "surrogateescape")
            headers[raw[:8].hex()] += 1
        elif suffix in ("key.txt", "line.txt"):
            index[table, suffix] = obj.read().m_Script.splitlines()

    def keys(table):
        return [json.loads(row) for row in index[table, "key.txt"]]

    sizes = {}
    for table in sorted(chunks):
        groups = index[table, "line.txt"]
        rows = [n for group in groups for n in json.loads(group)]
        if len(groups) != len(index[table, "key.txt"]) or sorted(rows) != list(range(len(rows))):
            raise ValueError(f"Unexpected key/line mapping: {table}")
        sizes[table] = {"keys": len(groups), "rows": len(rows), "chunks": chunks[table]}

    def group_sizes(table):
        return {k: len(json.loads(group)) for k, group in zip(keys(table), index[table, "line.txt"])}

    ability = defaultdict(list)
    for key in keys("HeroPowerAbilityOptionTable"):
        ability[key["Item1"]].append(key["Item2"])
    if {k: len(v) for k, v in ability.items()} != group_sizes("AbilityOptionsByGradeType"):
        raise ValueError("Ability option counts disagree")
    levels = defaultdict(list)
    for key in keys("HeroSkillEnhanceTable"):
        levels[key["Item1"]].append(key.get("Item2", 0))

    actions = json.loads(env.container["Assets/_Linked/ClientData/CreatureActions/Hero.Viper.json"].read().m_Script)
    frames = {row["Name"]: row.get("LastFrame") for row in actions}
    fps = constants["CreatureActionEvent"]["Fps"]
    job = reference["job"]
    if job["codeName"] != "Hero.Viper":
        raise ValueError("Expected Viper reference data")
    creature = job["creatureIndex"]
    hero_ids = [k["Item2"] for k in keys("HeroSkillTable") if k["Item1"] == creature]
    mastery_ids = set(keys("HeroSkillMasteryTable"))
    skill_ids = set(keys("SkillTable"))
    timings = {}
    for sid, skill in reference["skills"].items():
        action = skill.get("ActionName")
        if action:
            length = frames.get(action)
            duration = skill.get("DurationTimeMs")
            timings[action] = {"skillId": int(sid), "referenceMs": duration,
                               "matches": length is not None and duration is not None
                               and length * 1000 == duration * fps}

    selected = ["SkillTable", "HeroSkillTable", "HeroSkillMasteryTable", "HeroSkillEnhanceTable",
                "StatTypeTable", "HeroPowerAbilityOptionTable", "AbilityOptionsByGradeType",
                "HeroPowerAbilityGradeProbTable", "GearAbilityOptionTable", "GearAddAbilityOptionTable",
                "ArtifactOptionTable", "BattleConstantTable"]
    return {
        "client": version, "tableVersion": (assets / "table_version.txt").read_text().strip(),
        "bundleSha256": hashlib.sha256(bundle).hexdigest(),
        "bundle": {"textAssets": sum(x.type.name == "TextAsset" for x in env.objects),
                   "indexedTables": len(sizes), "namesEndingInTable": sum(k.endswith("Table") for k in sizes),
                   "tableChunkHeadersHex": headers, "selectedIndexes": {k: sizes[k] for k in selected}},
        "metadataConstants": constants,
        "viperLastFrames": frames,
        "skillEnhanceMaxKeyByStep": {step: max(values) for step, values in levels.items()},
        "abilityOptionKeysByGrade": ability,
        "artifactOptionKeys": keys("ArtifactOptionTable"),
        "battleConstantKeys": keys("BattleConstantTable"),
        "potentialCountCheck": check_potentials(keys("GearAbilityOptionTable"),
                                               index["GearAbilityOptionTable", "line.txt"]),
        "referenceCheck": {
            "source": reference["source"], "creatureIndexFromReference": creature,
            "heroSkillIdsAtIndex": hero_ids,
            "sameHeroSkillSet": set(hero_ids) == {s["SkillIndex"] for s in job["skills"]},
            "masteryCountAtIndex": group_sizes("CreatureIndexToSkillMasteryIndex")[creature],
            "referenceMasteryCount": len(job["masteries"]),
            "missingMasteryIds": sorted({m["MasteryIndex"] for m in job["masteries"]} - mastery_ids),
            "referenceSkillCount": len(reference["skills"]),
            "missingSkillIds": sorted(set(map(int, reference["skills"])) - skill_ids),
            "actionDurationComparison": timings,
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(r"C:\Nexon\MapleIdleRPG"))
    args = parser.parse_args()
    ref = json.loads((VIPER / "viper-skills.json").read_text(encoding="utf-8"))
    report = inspect(args.root, ref)
    output = VIPER / "client-inspection.json"
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(output)
