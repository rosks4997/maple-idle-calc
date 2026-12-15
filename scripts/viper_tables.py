"""Validate the selected client snapshot and expand options for a simulator. Python 3.10+."""
from collections import Counter, defaultdict
from decimal import Decimal
from fractions import Fraction
import json
from pathlib import Path
import re


DOCS = Path(__file__).resolve().parents[1] / "docs"
CLIENT = DOCS / "viper" / "client"
GRADES = dict(enumerate(("노말", "레어", "에픽", "유니크", "레전드리", "미스틱"), 1))
PARTS = {
    "Cap": "모자", "Clothes": "상의", "Pants": "하의", "Glove": "장갑", "Cape": "망토",
    "Shoulder": "어깨장식", "Belt": "벨트", "Shoes": "신발", "Ring": "반지", "Ring2": "반지2",
    "EyeAccessory": "눈 장식", "Pendant": "목걸이", "BrowAccessory": "얼굴 장식",
    "EarAccessory": "귀고리", "Pocket": "포켓",
}
STATS = {
    "Attack": "공격력", "Defence": "방어력", "DefenceR": "방어력", "MaxHp": "최대 HP",
    "MaxHpR": "최대 HP", "MaxMp": "최대 MP", "MaxMpR": "최대 MP", "MainStat": "주 스탯",
    "HitChance": "명중", "AvoidChance": "회피", "MpRegen": "초당 MP 회복",
    "AttackPower": "데미지", "DebuffResist": "디버프 내성", "MinDamageRatio": "최소 데미지 배율",
    "MaxDamageRatio": "최대 데미지 배율", "CriticalChance": "크리티컬 확률", "CriticalResist": "크리티컬 저항",
    "AttackSpeed": "공격 속도", "Toughness": "받는 피해 감소", "BonusGoldPercent": "메소 획득량",
    "BonusExpPercent": "경험치 획득량", "PiercePower": "방어 관통력", "AttackPowerToBoss": "보스 몬스터 데미지",
    "AttackPowerExcludeBoss": "일반 몬스터 데미지", "FinalDamage": "최종 데미지", "CriticalPower": "크리티컬 데미지",
    "BaseAttackPower": "기본 공격 데미지", "SkillPower": "스킬 데미지", "CoolTimeReduce": "스킬 재사용 대기시간 감소",
    "BaseAttackMaxHitCount": "기본 공격 대상 수 증가", "AllSkillLevel": "모든 스킬 레벨",
    "MainStatPerLevel1": "1레벨당 주 스탯", "MainStatRPerLevel4": "4레벨당 주 스탯%",
    "BuffDurationRatio": "버프 지속시간 증가", "SupporterDurationRatio": "동료 소환 지속시간 증가",
    **{k + suffix: k.upper() for k in ("Str", "Dex", "Int", "Luk") for suffix in ("", "R")},
}
ATTACKS = {114010: "훅 봄버", 114020: "피스트 인레이지", 114030: "전함 노틸러스",
           113020: "스크류 펀치", 111010: "써머솔트 킥", 112010: "쇼크 웨이브", 113010: "터닝 킥"}


def load(name):
    return json.loads((CLIENT / (name + ".json")).read_text(encoding="utf-8"))


CHARACTER = load("character")
PERCENT = {s["StatType"] for s in CHARACTER["StatTypeTable"] if s.get("DisplayType") == "Percent"}


def display(stat, raw):
    if stat == "CoolTimeReduce":
        return f"{raw / 1000:g}초"
    if stat in PERCENT or stat.endswith("R"):
        return f"{raw / 10:g}%"
    return str(raw)


def grade_name(code):
    return GRADES[int(code.removeprefix("Grade"))]


def gear_options(gear):
    for index, part, slot, grade, stat, value, prob in gear["optionRows"]:
        title = f"{grade_name(grade)} 등급 {PARTS[part]} [{slot + 1}번 슬롯]"
        yield title, stat, value, Fraction(prob, 1_000_000)


def ability_options(ability):
    """Yield (conversion level heading, stat, raw value, probability) for one slot."""
    grades = defaultdict(list)
    for row in ability["HeroPowerAbilityOptionTable"]:
        grades[row["GradeType"]].append(row["StatData"])
    for row in ability["HeroPowerAbilityGradeProbTable"]:
        if not row.get("Prob"):
            continue
        options = grades[row["GradeType"]]
        for stat in options:
            steps = stat["OptionStep"]
            prob = Fraction(row["Prob"], 10_000 * len(options) * (steps + 1))
            for i in range(steps + 1):
                value = stat["MinValue"] + (stat["MaxValue"] - stat["MinValue"]) * i // steps
                yield f"어빌리티 변환 레벨 {row['Level']}", stat["Type"], value, prob


def check_now(name, options):
    """Compare every result, including duplicates, at the published 9 decimal places."""
    text = (DOCS / "now" / (name + ".md")).read_text(encoding="utf-8")
    expected, actual, sums = Counter(), Counter(), Counter()
    for section in text.split("\n### ")[1:]:
        heading, body = section.split("\n", 1)
        for label, prob in re.findall(r"^\| (.+?) \| ([\d.]+)% \|", body, re.M):
            # Additional potential uses 1.0초 where normal potential uses 1초.
            label = re.sub(r"(\d)\.0+(?=초|%|$)", r"\1", label)
            expected[heading.strip(), label, Decimal(prob)] += 1
    for heading, stat, value, prob in options:
        label = f"{STATS[stat]} {display(stat, value)}"
        percentage = Decimal(prob.numerator * 100) / prob.denominator
        actual[heading, label, percentage.quantize(Decimal("0.000000001"))] += 1
        sums[heading] += prob
    if not sums or set(sums.values()) != {1}:
        raise ValueError(f"Invalid probability totals for {name}")
    if expected != actual:
        missing, extra = expected - actual, actual - expected
        raise ValueError(f"{name} mismatches: {missing.total()} / {extra.total()} "
                         f"NOW {missing.most_common(2)} vs client {extra.most_common(2)}")
    return len(sums), actual.total()


def validate():
    gear = load("gear")
    result = {}
    for kind in ("잠재", "에디셔널_잠재"):
        key = f"장비_슬롯_강화-{kind}_옵션_변경"
        result[kind] = check_now(key, gear_options(gear))
    result["어빌리티"] = check_now("육성-용사의_힘_어빌리티_변환_레벨", ability_options(load("ability")))
    return result


if __name__ == "__main__":
    for key, (groups, count) in validate().items():
        print(f"{key} {groups} groups, {count} rows OK")
