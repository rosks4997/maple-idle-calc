"""Rebuild the personal Viper workbook from verified local snapshots (XlsxWriter)."""
import re
from collections import defaultdict

import xlsxwriter

from viper_tables import (ATTACKS, CHARACTER, CLIENT, DOCS, PARTS, STATS,
                          display, grade_name, load, validate)


def build():
    validate()
    s, b, a, g = (load(k) for k in ("skills", "ability", "artifacts", "gear"))
    skills = {r["SkillIndex"]: r for r in s["SkillTable"]}
    frames = {r["Name"]: r for r in s["HeroViperActions"]}
    fps = CHARACTER["metadataConstants"]["CreatureActionEvent"]["Fps"]
    caps = {step: max(r.get("Level", 0) for r in s["HeroSkillEnhanceTable"]
                      if r["JobStep"] == step) for step in range(1, 5)}
    levels = {r["Level"]: r["Factor"] for r in s["SkillLevelFactorTable"]}
    book = xlsxwriter.Workbook(CLIENT / "viper.xlsx")
    book.set_properties({"title": "바이퍼 전투와 성장 데이터", "author": "maple-idle-calc"})

    def style(**kwargs):
        return book.add_format({"font_name": "맑은 고딕", "font_size": 10, "valign": "vcenter",
                                "font_color": "#122F46", **kwargs})

    title = style(font_color="white", bg_color="#123550", bold=True, font_size=15, indent=1)
    note = style(font_color="#1A5263", bg_color="#E8F5F3", indent=1)
    head = style(font_color="white", bg_color="#116E73", bold=True, align="center")
    entry = style(bg_color="#FFE8AB", font_color="#834000", align="center", bold=True, font_size=12)
    body = {}
    for i, color in enumerate(("#FFFFFF", "#F0F6FA")):
        for kind, fmt in [("text", "General"), ("pct", "0.0000%"), ("ms", '0.0" ms"'),
                          ("ratio", "0.0%"), ("factor", '0.00"x"')]:
            body[i, kind] = style(bg_color=color, num_format=fmt, align="center")

    def sheet(name, label, description, headers, widths, freeze=1, start=3):
        ws = book.add_worksheet(name)
        ws.hide_gridlines(2)
        ws.set_tab_color("#116E73" if name != "스킬 타이밍" else "#E6A43C")
        ws.set_default_row(22)
        ws.set_row(0, 34)
        ws.set_row(1, 26)
        ws.set_row(start, 26)
        for j, width in enumerate(widths):
            ws.set_column(j, j, width)
        ws.merge_range(0, 0, 0, len(widths)-1, label, title)
        ws.merge_range(1, 0, 1, len(widths)-1, description, note)
        ws.write_row(start, 0, headers, head)
        ws.freeze_panes(start+1, freeze)
        ws.set_landscape()
        ws.fit_to_pages(1, 0)
        ws.repeat_rows(0, start)
        ws.set_zoom(90)
        return ws

    def rows(ws, data, formats=None, start=3):
        for i, record in enumerate(data, start+1):
            for j, value in enumerate(record):
                fmt = body[i % 2, (formats or {}).get(j, "text")]
                if isinstance(value, tuple):
                    ws.write_formula(i, j, value[0], fmt, value[1])
                else:
                    ws.write(i, j, value, fmt)
        ws.autofilter(start, 0, start + len(data), len(data[0])-1)

    w = sheet("스킬 타이밍", "01    바이퍼   /   공격 속도에 따른 발동·피해 시점     ·     1.19.0   /   테이블 133",
              "노란 칸에 최종 공격 속도를 입력하세요. 50%는 50으로 입력합니다. 아래 시간은 시전 시작 기준이며 한 행동 동안 공속이 일정하다고 가정합니다.",
              ["스킬", "ID", "대상 조건", "행동 끝 F", "발동 F", "원본 틱 ms", "추가 지연 ms", "조정 발동", "예상 피해", "행동 종료", "횟수", "Lv1 / 타", "상한 Lv", "상한 / 타", "기본 쿨 s"],
              [23,12,17,13,12,16,17,15,15,15,10,14,12,15,13], 2, 5)
    w.write("A4", "최종 공속 (%)", head)
    w.write_number("B4", 0, entry)
    w.data_validation("B4", {"validate": "decimal", "criteria": "between", "minimum": 0,
                              "maximum": 150, "error_title": "공속 범위", "error_message": "0~150을 입력하세요."})
    w.write("C4", "진행 배속", head)
    w.write_formula("D4", "=1+MAX(0,MIN(150,B4))/100", body[1, "factor"], 1)
    w.merge_range("E4:O4", "F는 30fps 기준 환산 프레임입니다. 피스트 인레이지는 보스일 때 두 줄을 합산합니다. 전함 노틸러스는 행동 종료 후에도 피해가 예약됩니다.", note)
    w.set_row(3, 28)
    attacks, curves = [], []
    for sid, name in ATTACKS.items():
        sk = skills[sid]
        event = frames[sk["ActionName"]]
        tick = int(sk["TickTimeMs"][0])
        duration = int(sk["DurationTimeMs"])
        cap = caps[next(r["JobStep"] for r in s["HeroSkillTable"] if r["SkillIndex"] == sid)]
        assert duration * fps == event["LastFrame"] * 1000
        assert not any(re.search("Hit|Attack", e["Type"]) for e in event["Events"])
        for op in sk["Operations"]:
            if not op or op.get("Type") != "GetDamageR":
                continue
            condition = "보스 추가" if "CreatureIsBoss" in op.get("EnableCondition", "") else "공통"
            delay = op.get("DelayMs", 0) + op.get("QueueDelayMs", [0])[0]
            assert not {"SyncQueueDelayBySkillSpeed", "ApplySkillSpeed"}.intersection(op.get("Flag","").split(", "))
            raw, hits = int(op["Values"][0]), int(op["Values"][2])
            col = op["ValueLevelFactors"][1]
            row = len(attacks) + 7
            maximum = raw * levels[cap][col] // 1000
            attacks.append([name, sid, condition, event["LastFrame"], tick * fps / 1000, tick, delay,
                            (f"=F{row}/$D$4", tick), (f"=H{row}+G{row}", tick+delay),
                            (f"=D{row}*1000/{fps}/$D$4", duration), hits, raw/1000, cap, maximum/1000,
                            int(sk.get("CoolTimeMs",0))/1000 or "—"])
            for lv in range(1, cap+1):
                per_hit = raw * levels[lv][col] // 1000
                curves.append([name, sid, condition, lv, col, levels[lv][col], per_hit, per_hit/1000,
                               hits, hits*per_hit/1000, int(op.get("MaxHitCount",0)) or "부모 대상"])
    rows(w, attacks, {7:"ms", 8:"ms", 9:"ms", 11:"ratio", 13:"ratio"}, 5)
    for i, text in enumerate([
        "시점은 SkillTable의 TickTimeMs와 작업별 지연으로 계산합니다. Hero.Viper.json의 PlayAnimation·CreateEffect는 타격 이벤트가 아닙니다.",
        "조정 발동과 행동 종료는 공속 배속으로 나눕니다. 보스 후속타 200ms와 전함 대기 2,000ms는 그대로 더합니다. 쿨타임은 별도입니다.",
        "서버 틱, 직전 행동의 남은 시간, 마스터리, 재사용 대기시간 감소와 연계 스킬은 반영하지 않은 단일 시전 모델입니다.",
        "계수는 1타 기준입니다. 레벨별 수치는 다음 시트에서 확인하세요. 차수 강화 상한 위의 추가 스킬 레벨은 JSON의 Factor를 참조하세요.",
        "바이퍼 STR 100% · DEX 25%    /    기본 크리티컬 데미지 30%    /    최소·최대 데미지 배율 65% · 100%    /    공속 상한 150%",
    ], 15):
        w.merge_range(i, 0, i, 14, text, note)
        w.set_row(i, 26)

    w = sheet("스킬 레벨", "02    스킬 레벨별 직접 피해 계수",
              "SkillTable × SkillLevelFactorTable. 합산은 한 대상에게 모든 타격이 적중할 때의 계수입니다. 추가 효과나 방어력은 제외했습니다.",
              ["스킬","ID","조건","레벨","계수 열","배율 원값","1타 원값","1타","횟수","합산","최대 대상"],
              [23,13,17,10,12,15,14,14,10,16,15],2)
    rows(w, curves, {7:"ratio",9:"ratio"})

    w = sheet("어빌리티", "03    어빌리티   /   등급별 78개 후보",
              "원값은 게임 내부 단위입니다. 각 등급 내 후보는 균등하고 각 후보의 결과 수는 OptionStep + 1입니다. 한 줄의 등급 확률은 다음 시트를 참조하세요.",
              ["등급","코드","능력치","내부 이름","최소","최대","최소 원값","최대 원값","OptionStep","결과 수"],
              [15,13,26,30,14,14,15,15,17,12])
    items = []
    for row in b["HeroPowerAbilityOptionTable"]:
        d, grade = row["StatData"], row["GradeType"]
        t, low, high = d["Type"], d["MinValue"], d["MaxValue"]
        items.append([grade_name(grade), grade, STATS[t], t, display(t,low), display(t,high), low, high,
                      d["OptionStep"], d["OptionStep"]+1])
    rows(w, items)
    w = sheet("변환 확률", "04    어빌리티 변환 레벨별 한 줄 등급 확률",
              "HeroPowerAbilityGradeProbTable. Prob 합계는 레벨마다 10,000입니다. 비용은 잠금 0개 기준 명예의 훈장 수입니다.",
              ["변환 레벨","노말","레어","에픽","유니크","레전드리","미스틱","합계","변환 비용"],
              [16,15,15,15,15,15,15,15,16])
    probs = {(r["Level"],r["GradeType"]):r.get("Prob",0) for r in b["HeroPowerAbilityGradeProbTable"]}
    data = []
    for r in b["HeroPowerAbilityLevelTable"]:
        level = r["Level"]
        pc = [probs[level, f"Grade{i}"]/10000 for i in range(1,7)]
        data.append([level,*pc,sum(pc),r["ChangeOptionCosts"][0]["CostData"]["Count"]])
    rows(w, data, {i:"pct" for i in range(1,8)})
    w = sheet("슬롯 개방", "05    용사의 힘 단계별 어빌리티 개방",
              "변환 레벨과 별개입니다. HeroPowerAbilityTable의 ReqMissionIndex를 MissionTable의 요구 단계와 연결했습니다.",
              ["용사의 힘 단계","누적 슬롯 수","새로 열린 칸","미션 ID","조건식","요구값"],
              [21,19,18,16,34,16])
    data = []
    for r in b["slotCounts"]:
        m = next((m for m in b["MissionTable"] if m["ReqProgress"]==r["level"]), {})
        data.append([r["level"],r["count"],r["count"] or "—",m.get("MissionIndex","—"),
                     m.get("EventCondition","—"),m.get("ReqProgress","—")])
    rows(w, data)

    opts = {o["OptionIndex"]:o["StatData"] for o in a["ArtifactOptionTable"]}
    refs = defaultdict(list)
    art = a["ArtifactTable"]
    text = (DOCS/"now"/"소환-유물_상자.md").read_text(encoding="utf-8").split("### 유물 상자\n",1)[1]
    names = re.findall(r"^\| (.+?) \| [\d.]+% \|",text.split("\n## ",1)[0], re.M)
    w = sheet("유물", "06    유물 39종   /   보유 옵션과 장착 스킬",
              "한글명은 넥슨 NOW 유물 상자 순서로 추정했습니다. 계산에는 설치본 ID와 명시적인 CollectionOptionIndices를 사용하세요. 장착 효과는 별도입니다.",
              ["ID","등급","이름 후보","내부 코드","보유 옵션 ID","기본 보유 효과","장착 스킬 첫 ID","장착 스킬 수"],
              [10,15,31,23,23,42,22,18])
    data = []
    for item, name in zip(art,names,strict=True):
        ids = item["CollectionOptionIndices"]
        effects = []
        for key in ids:
            refs[key].append(item["Index"])
            d = opts[key]
            effects.append(STATS[d["Type"]]+" "+display(d["Type"],d["Value"]))
        data.append([item["Index"],grade_name(item["GradeType"]),name,item["ArtifactCode"],
                     ", ".join(map(str,ids))," · ".join(effects),item["EquipSkillIndices"][0],len(item["EquipSkillIndices"])])
    rows(w, data)
    w = sheet("보유 옵션", "07    ArtifactOptionTable   /   41개 옵션",
              "효과량은 Value 기준입니다. Factor는 ArtifactLevelStatFactorTable의 열 번호입니다. 직접 참조가 없는 행은 임의로 다른 유물에 합산하지 마세요.",
              ["옵션 ID","능력치","내부 이름","기본값","원값","Factor","직접 참조하는 유물 ID"],
              [16,26,30,16,13,13,39])
    rows(w, [[idx, STATS[d["Type"]], d["Type"], display(d["Type"],d["Value"]), d["Value"],
              d["Factor"], ", ".join(map(str,refs[idx])) or "직접 참조 없음"] for idx,d in opts.items()])

    w = sheet("장비 부위", "08    잠재 · 에디셔널   /   넥슨 NOW 대응표",
              "게임 SlotIndex 0·1·2는 화면의 1·2·3번 슬롯입니다. 필터 순서는 옵션 ID 앞자리와 다를 수 있습니다. 예시는 각 부위 미스틱 1번 슬롯 첫 행입니다.",
              ["필터 순서","게임 부위","넥슨 NOW","내부 0","내부 1","내부 2","예시 옵션","수치","설정 확률"],
              [15,24,18,13,13,13,31,14,16])
    first = {r[1]:r for r in g["optionRows"] if r[0]%10000==6001}
    parts = sorted(g["GearPartTypeTable"],key=lambda p:p["FilterSortOrder"])
    data = []
    for item in parts:
        part = item["PartType"]
        _,_,_,_,stat,v,prob = first[part]
        data.append([item["FilterSortOrder"],part,PARTS[part],"1번","2번","3번",STATS[stat],display(stat,v),prob/1e6])
    rows(w,data,{8:"pct"})
    w = sheet("잠재 공통", "09    일반 잠재 · 에디셔널 공통   /   6,980개 결과",
              "두 표의 모든 옵션 행이 같습니다. 부위·현재 등급·화면 슬롯으로 필터링하세요. 표시 수치가 같은 결과도 별도 행이며 한 조합의 확률 합은 100%입니다.",
              ["옵션 ID","부위","내부 부위","현재 등급","슬롯","SlotIndex","옵션","내부 스탯","수치","원값","확률","Prob"],
              [15,14,22,14,10,13,28,30,13,11,15,13],2)
    rows(w, [[idx,PARTS[part],part,grade_name(grade),slot+1,slot,STATS[t],t,display(t,v),v,p/1e6,p]
             for idx,part,slot,grade,t,v,p in g["optionRows"]], {10:"pct"})
    book.close()


if __name__ == "__main__":
    build()
