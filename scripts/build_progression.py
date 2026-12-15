"""Build and cross-check scroll, enchantment and journey data for the Vite app."""
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
WEB = ROOT / 'public' / 'maple'
LOCAL = DOCS / 'viper' / 'client'
NOW = DOCS / 'now'
src = json.loads((LOCAL / 'progression-source.json').read_text(encoding='utf8'))
icons = json.loads((WEB / 'icons.json').read_text(encoding='utf8'))
assert icons['version'] == src['version']
stats = json.loads((LOCAL / 'combat-stats.json').read_text(encoding='utf8'))['stats']


def table(key):
    return src[key + 'Table']


def costs(entries):
    counts = Counter()
    for e in entries:
        counts[e['Value']] += e['Count']
    return dict(counts)


def scroll_data():
    options = {r['Index']:r for r in table('GearScrollOption')}
    titles = {1:'주문서 초기화', 2:'노말 강화 주문서(40%)', 3:'레어 강화 주문서(40%)',
              4:'레어 강화 주문서(25%)', 5:'에픽 강화 주문서(70%)', 6:'에픽 강화 주문서(30%)',
              7:'에픽 강화 주문서(15%)', 2101:'자쿰의 주문서(하급)', 2102:'자쿰의 주문서(중급)',
              2201:'혼테일의 주문서(하급)', 2202:'혼테일의 주문서(중급)',
              2211:'핑크빈의 주문서(하급)', 2212:'핑크빈의 주문서(중급)',
              10001:'알쏭달쏭 주문서', 10002:'확신의 주문서'}
    scrolls = []
    for r in table('GearScroll'):
        num = r['Index']
        if 'ViewLevel' in r:
            name = f"{r['ViewLevel']}레벨 주문서({r['SuccessProb']//10}%)"
            category = 'trace'
        elif num in (2001,2002,2003):
            name = 'BRUCE 이벤트 ' + str(num - 2000)
            category = 'event'
        else:
            name = titles[num]
            category = 'reset' if num == 1 else 'slot' if num >= 10000 else 'raid' if num >= 2100 else 'drop'
        effects = {}
        for ix in r.get('GearScrollOptionIndices', []):
            o = options[ix]
            outcomes = [{'raw':e['Value'],'p':e['Prob']/1000} for e in o['GearScrollOptionProbDatas']]
            assert sum(e['Prob'] for e in o['GearScrollOptionProbDatas']) == 1000
            assert o['StatType'] not in effects
            effects[o['StatType']] = outcomes
        scrolls.append(dict(id=num, name=name, kind=category, grade=r['GradeType'],
                            icon=icons['scrolls'][str(num)], nameKey=r['NameLocalKey'],
                            viewLevel=r.get('ViewLevel'), requireLevel=r.get('RequireLevel'),
                            baseP=r.get('SuccessProb',0)/1000 if num!=1 else None,
                            onlySlots=r.get('TargetGearScrollSlotIndices', []),
                            costs=costs(r['Costs']), effects=effects))
    save, = table('GearScrollSaveLoad')
    guild = sorted(table('GuildMemberSkill'),key=lambda g:g['Level'])
    rules = dict(slotBonus=[v.get('IncreaseSuccessRate',0)/1000 for v in table('GearScrollSlot')],
                 membershipBonus=0.02, guildBonus=[0]+[v['StatData']['Value']/1000 for v in guild],
                 guildLevelRequired=guild[0]['ReqGuildLevel'], save=costs(save['SaveCosts']),
                 load=costs(save['LoadCosts']))
    assert [v['Index'] for v in table('GearScrollSlot')] == list(range(1,11))
    assert rules['slotBonus'] == [0,0,0,0,.1,0,0,0,0,.2] and rules['guildBonus'] == [0,.01,.02,.03]
    assert len(scrolls)==31 and len(options)==966
    return dict(version=src['version'], rules=rules, scrolls=scrolls)


def enchant_data():
    rows = []
    for x in table('GearInscriptionScroll'):
        data = x['StatData']
        rows.append(dict(id=x['Index'], kind=x['GearInscriptionScrollType'], grade=x['GradeType'],
                         icon=icons['inscriptions'][str(x['Index'])], baseP=x['SuccessProb']/1000,
                         stat=data['Type'], minRaw=data['MinValue'], maxRaw=data['MaxValue'],
                         optionStep=data['OptionStep'], costs=costs(x['Costs'])))
    assert len(rows)==127
    return dict(version=src['version'], inscriptions=rows)


def journey_data():
    base, = table('JourneyTreasure')
    move, = table('JourneyTreasureMoveUp')
    unlock = next(v for v in table('Content') if v['ContentName']==base['ReqContentName'])
    exp = table('JourneyTreasureLevel')
    assert [v['Level'] for v in exp] == list(range(1,1001))
    boost = [dict(gain=v['MoveUpRate']/1000,p=v['Prob']/1000) for v in move['JourneyTreasureMoveUpProbDatas']]
    names = {'SCROLL_STARFORCE':'스타포스 강화 주문서','MIRACLE_CUBE':'미라클 큐브','MAGIC_SCROLL':'주문의 흔적','Gold':'메소'}
    rewards = []
    for i in range(1,5):
        stages = [v for v in table('JourneyTreasureReward') if v['Index']==i]
        assert [v['Level'] for v in stages]==[1,2,3,4,5]
        code = stages[0]['Reward']['Value']
        assert all(v['Reward']['Value']==code for v in stages)
        rewards.append(dict(id=i, code=code, name=names[code], icon=icons['items'][code],
                            counts=[v['Reward']['Count'] for v in stages],
                            panels=[v['PanelGradeType'] for v in stages]))
    assert len(rewards)==len(names)
    return dict(version=src['version'], unlockStage=f"{unlock['RequireChapterIndex']}-{unlock['RequireDungeonIndex']}",
                stackLevels=base['StackableLevelCount'], weeklyAds=move['AdMoveUpCount'],
                weeklyPremiumExtra=1, reset=move['MoveUpResetType'], boosts=boost,
                expRateByChapter={str(x['ChapterIndex']):x['ExpRate'] for x in table('JourneyTreasureExpRate')},
                reqExpByLevel=[None]+[int(x['ReqExp']) for x in exp], cards=rewards)


def trail_data():
    bonus = {v['JourneyAdditionalOptionIndex']:v['StatData'] for v in table('JourneyAdditionalOption')}
    prices = {v['ChapterIndex']:v['Reward']['Count'] for v in table('JourneyChestReward')}
    prob = {(v['JourneyOptionProbGroupIndex'],v['OptionSlot'],v['Grade']):v['Prob']
            for v in table('JourneyOptionGradeProb')}
    steps = []
    for r in table('JourneyStep'):
        ix = r['JourneyStepIndex']
        slots = []
        for slot in range(1,4):
            rows = [o for o in table('JourneyOption') if o['JourneyOptionGroupIndex']==r['JourneyOptionGroupIndex']
                    and o['OptionSlot']==slot]
            assert len(rows)==7 and len({v['StatData']['Type'] for v in rows})==1
            values = []
            for o in rows:
                grade = o['GradeType']
                weight = prob[r['JourneyOptionProbGroupIndex'],slot,grade]
                values.append(dict(grade=grade,raw=o['StatData']['Value'],p=weight/10000))
            assert sum(round(v['p']*10000) for v in values)==10000
            slots.append(dict(slot=slot,stat=rows[0]['StatData']['Type'],outcomes=values))
        steps.append(dict(chapter=ix, dungeon=r['RequireDungeonIndex'], icon=icons['journey'][str(ix)],
                          openSeconds=r['StepOpenDelaySeconds'], openCost=costs(r['StepOpenCost']),
                          openReward=costs(r['StepOpenReward']), change=costs(r['OptionChangeCost']),
                          lock=costs(r['OptionLockChangeCost']),changeWithCache=costs(r['OptionChangeCostWithCache']),
                          lockWithCache=costs(r['OptionLockChangeCostWithCache']), chestCoins=prices[ix],
                          additional={b['Type']:b['Value'] for b in bonus[r['JourneyAdditionalOptionIndex']]},
                          slots=slots))
    box, = table('JourneyChest')
    return dict(version=src['version'], steps=steps, chest=dict(reset=box['ResetJourneyBlessTimingType'],
                freeResets=box['FreeResetJourneyBlessCount'], receive=box['ReceiveRewardTimingType'],
                bonus={v['GradeType']:v.get('Value',0)/1000 for v in box['JourneyBlessGradeBonusRateDatas']},
                probabilities={v.get('GradeType','none'):{a['GradeType']:a['Prob']/1000
                               for a in v['JourneyBlessProbDatas']} for v in table('JourneyBless')}))


def blocks(path):
    for part in re.split(r'^### ',path.read_text(encoding='utf8'),flags=re.M)[1:]:
        title = part.splitlines()[0].strip()
        records = re.findall(r'^\| (.+?) \| ([\d.]+)% \|',part,re.M)
        yield title, [(s, Decimal(prob)/100) for s,prob in records]


def check_option(label, stat, raw):
    match = re.fullmatch(r'(.+) ([\d,.]+)(%?)',label)
    assert match, label
    name, number, pct = match.groups()
    assert stats[stat]['name']==name, (stat, label)
    assert (stats[stat]['unit']=='‰') == bool(pct), (stat, label)
    assert Decimal(number.replace(',','')) * (10 if pct else 1) == raw, (label, raw)


def verify(scroll, journey, trail):
    by_name = {s['name']:s for s in scroll['scrolls']}
    rules = scroll['rules']
    cases = set()
    random_outcomes = 0
    for path in NOW.glob('장비_슬롯_강화-주문서_강화_*.md'):
        for title, records in blocks(path):
            name, _, detail = title.partition(' - ')
            s = by_name[name]
            if records[0][0] != '성공':
                stat = next(k for k in s['effects'] if detail==stats[k]['name'])
                for (label,p), o in zip(records, s['effects'][stat], strict=True):
                    check_option(label, stat, o['raw'])
                    assert p==Decimal(str(o['p']))
                    random_outcomes += 1
                continue
            slot = 10 if detail.startswith('10단계') or s['id']==10002 else 5 if detail.startswith('5단계') else 1
            guild = re.search(r'길드스킬 (\d)레벨',detail)
            level = int(guild[1]) if guild else 0
            premium = '멤버십 보유' in detail
            p = min(1, s['baseP'] + rules['slotBonus'][slot-1] + rules['guildBonus'][level]
                    + rules['membershipBonus'] * premium)
            assert records[0][1]==Decimal(str(round(p,6))) and sum(v[1] for v in records)==1, title
            cases.add((s['id'],slot,level,premium))
    assert len(cases)==609 and random_outcomes==21, (len(cases),random_outcomes)

    count = 0
    for title, records in blocks(NOW/'육성-용사의_여정.md'):
        m = re.fullmatch(r'(\d+)챕터 (\d)번 슬롯',title)
        if not m:
            if title=='보물 경험치':
                assert [(Decimal(a.split()[-1][:-1])/100,p) for a,p in records]==[
                    (Decimal(str(v['gain'])), Decimal(str(v['p']))) for v in journey['boosts']]
            continue
        option = trail['steps'][int(m[1])-20]['slots'][int(m[2])-1]
        for (label,p), o in zip(records, option['outcomes'], strict=True):
            check_option(label, option['stat'], o['raw'])
            assert p==Decimal(str(o['p'])), (title,label,p)
            count += 1
    assert count == 651
    guide = (DOCS/'official/10-02-성장.md').read_text(encoding='utf8').split('### 여정의 보물')[1].split('\n## ')[0]
    for card in journey['cards']:
        row = next(r for r in guide.splitlines() if r.startswith('| '+card['name']+' |'))
        vals = [int(v.replace(',','')) * (10000 if unit=='만' else 1)
                for v,unit in re.findall(r'([\d,]+)(개|만)',row)]
        assert vals == card['counts'], (card,vals)
    print('OK',len(cases),'success cases,',random_outcomes,'random entries,', count,'trail rows, 20 reward amounts')


if __name__ == '__main__':
    scroll = scroll_data()
    journey = journey_data()
    trail = trail_data()
    enchant = enchant_data()
    verify(scroll, journey, trail)
    for name, data in [('scrolls',scroll), ('journey',journey), ('journey-trail',trail), ('inscriptions',enchant)]:
        (WEB / f'{name}.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
