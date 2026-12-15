"""Validate the personal combat snapshot and optionally build its XlsxWriter workbook."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
CLIENT = ROOT / 'docs' / 'viper' / 'client'
MODES = ('GuildBoss', 'GuildLeague', 'GuildTraining', 'InfernoWolf')


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def validate():
    s, g, c, p = [read(CLIENT / f'{name}.json') for name in
                  ('combat-stats', 'guild-combat', 'chapter-bosses', 'pvp-combat')]
    for k in ('clientVersion', 'tableVersion', 'bundleSha256'):
        assert s[k] == g[k] == c[k] == p[k]
    assert len(s['stats']) == len({v['id'] for v in s['stats'].values()}) == 88
    for k, end in [('avoidChanceByGap', 700), ('debuffAvoidChanceByGap', 700),
                   ('debuffDurationReductionByGap', 850)]:
        v = s['gap'][k]
        assert len(v) == 101 and v == sorted(v) and v[0] == 0 and v[-1] == end
    accuracy = ROOT / 'data' / 'accuracy.json'
    if accuracy.exists():
        assert s['gap']['avoidChanceByGap'] == read(accuracy)['avoidChanceByGap']
    old = {v['stage']: v for v in read(ROOT / 'data' / 'stage-bosses.json')['bosses']}
    assert len(c['bosses']) == 50
    for r in c['bosses']:
        z = old[r['stage']]
        assert all(z[k] == r[k] for k in ('defense', 'accuracy', 'evasion'))
        assert abs(r['bossHp']/z['bossHp']-1) < 0.0001
    gb, gl, gt, fw = (g[t] for t in MODES)
    assert [g[t]['timeLimitMs'] for t in MODES] == [50000, 35000, 90000, 120000]
    assert [g[t]['playerDamageRoot'] for t in MODES] == [1, 1, 3, 1]
    assert [len(g[t]['camps']) for t in MODES] == [2, 21, 111, 1]
    for mode, first, n in [(gb, 3100001, 51), (gl, 5002001, 81)]:
        assert [v['tier'] for v in mode['tierStats']] == list(range(first, first+n))
        steps = mode['scoreSteps']
        assert len(steps) == 19 and steps[-1]['limit'] is None
        assert all(a['limit'] < b['limit'] for a, b in zip(steps[:-2], steps[1:-1]))
    assert [r['minVisualRank'] for r in gl['rankTiers']] == list(range(1, 151))
    for r in gl['tierStats']:
        assert r['bossBonusCapAccuracy'] == r['evasion'] + 30
        assert r['minionInitialBonusCapAccuracy'] == r['minionInitialEvasion'] + 30
    for group, a, b in [('normal', 100, 3), ('special', 1250, 10)]:
        rows = [r for r in gt['spawnStats'] if r['group'] == group]
        assert [r['spawnNo'] for r in rows] == list(range(1, 51))
        for n, r in enumerate(rows, 1):
            assert r['score'] == 3 * (a*n + b*(n-1)**3)
    assert [r['level'] for r in fw['levels']] == list(range(1, 101))
    for r in fw['levels']:
        assert r['attackPowerRamp'] == (r['level'] % 5 == 0)
        assert r['defenseBelowHalf'] == r['defense'] * 2.5
        assert r['attackBelowHalf'] * 10 == r['attack'] * 13
    assert [len(g['guildSkills'][k]) for k in ('member', 'mastery')] == [166, 163]
    assert [r['level'] for r in p['levelFactors']] == list(range(1, 301))
    assert p['levelFactors'][99] == {'level': 100, 'arena': 101951, 'colosseum': 95933}
    return s, g, c['bosses'], p


def build(s, g, chapters, p):
    import xlsxwriter

    setup = ROOT / 'data' / 'my-setup.json'
    stats = read(setup).get('statsWindow', {}) if setup.exists() else {}
    acc = int(stats.get('accuracy', 0))
    alt = max(0, acc - 8)
    pierce, extra = stats.get('piercePower', 0)/100, .1
    gb, gl, gt, fw = (g[t] for t in MODES)
    book = xlsxwriter.Workbook(CLIENT / 'combat-stats.xlsx')
    book.set_properties({'title': '바이퍼 길드 전투와 명중 비교', 'author': 'maple-idle-calc'})

    def style(**kw):
        return book.add_format({'font_name': '맑은 고딕', 'font_size': 10, 'font_color': '#18364A',
                                'align': 'center', 'valign': 'vcenter', **kw})

    title = style(bg_color='#132F49', font_color='white', bold=True, font_size=15, align='left', indent=1)
    note = style(bg_color='#E5F3F0', font_color='#155859', align='left', indent=1, text_wrap=True)
    head = style(bg_color='#11675F', font_color='white', bold=True, text_wrap=True)
    link = style(bg_color='#E2F1FC', font_color='#14578A', bold=True, underline=True)
    warn = style(bg_color='#FCE7CD', font_color='#843513')
    fmt = {'t':'General', 'i':'#,##0', 'p':'0.0%', 'd':'+0.00%;-0.00%;0.00%',
           'x':'0.00000"x"', 'e':'0.00000E+00', 'n':'0.00'}
    body = {(i, k): style(bg_color=bg, num_format=spec)
            for i, bg in enumerate(('#FFFFFF', '#F0F5F8')) for k, spec in fmt.items()}

    def sheet(name, desc, cols, green=False):
        ws = book.add_worksheet(name)
        ws.set_tab_color('#11675F' if green else '#37648E')
        ws.hide_gridlines(2)
        ws.set_default_row(22)
        ws.set_row(0, 34)
        ws.set_row(1, 38)
        ws.set_row(3, 32)
        ws.set_landscape()
        ws.fit_to_pages(1, 0)
        ws.repeat_rows(0, 3)
        ws.set_zoom(90)
        for j, (_, width) in enumerate(cols):
            ws.set_column(j, j, width)
        ws.merge_range(0, 0, 0, len(cols)-1, '바이퍼   /   ' + name, title)
        ws.merge_range(1, 0, 1, len(cols)-1, desc, note)
        if name != '입력':
            ws.write_row(3, 0, [c[0] for c in cols], head)
            ws.write_url(2, 0, "internal:'입력'!A1", link, '← 입력')
            ws.freeze_panes(4, 2 if green else 1)
        return ws

    def grid(name, desc, cols, kinds, rows, green=False):
        ws = sheet(name, desc, cols, green)
        assert len(cols) == len(kinds)
        for i, row in enumerate(rows, 4):
            for j, (x, kind) in enumerate(zip(row, kinds, strict=True)):
                if kind == 'h':
                    kind = 'e' if x is not None and x >= 1e12 else 'i'
                f = body[i % 2, kind]
                if isinstance(x, tuple):
                    ws.write_formula(i, j, x[0], f, x[1])
                else:
                    ws.write(i, j, x, f)
        ws.autofilter(3, 0, len(rows)+3, len(cols)-1)
        return ws

    home = sheet('입력', f"클라이언트 {s['clientVersion']}   ·   테이블 {s['tableVersion']}       노란 칸을 바꿔 비교하세요. 비교 명중은 현재보다 8 낮은 예시입니다. 방어 관통력은 %로 입력하세요.",
                 [('', width) for width in (20, 17, 17, 17, 17, 17, 17, 17)])
    home.set_tab_color('#DA913A')
    home.freeze_panes(4, 0)
    for j, (label, val, key) in enumerate([('현재 명중', acc, 'MyAcc'), ('비교 명중', alt, 'AltAcc'),
                                          ('현재 방어 관통', pierce, 'MyPierce'), ('추가 관통 옵션', extra, 'AddPierce')]):
        col = j*2 + 1
        home.write(3, col-1, label, head)
        home.write(3, col, val, style(bg_color='#FFEDAA', font_color='#83420B', bold=True, font_size=12,
                                      num_format='0' if j < 2 else '0.0%'))
        home.data_validation(3, col, 3, col, {'validate':'integer' if j < 2 else 'decimal',
                             'criteria':'between', 'minimum':0, 'maximum':[999999,999999,.999,1][j]})
        book.define_name(key, "='입력'!$" + 'BDFH'[j] + "$4")
    home.merge_range('A6:H6', '회피가 발생하지 않는 마지막 구간   /   콘텐츠 이름을 누르면 상세 수치로 이동합니다.', note)
    home.write_row(6, 0, ['콘텐츠', '기준', '현재 명중', '비교 명중', '첫 회피', '최대 회피', '초기 시간', '피해 보정'], head)
    gap = s['gap']
    grid('차이표', '대상 수치에서 공격자 수치를 뺍니다. 0 미만은 0, 100 초과는 100을 사용합니다. 디버프 내성은 지속시간에 적용됩니다.',
         [('차이', 14), ('회피 확률', 19), ('디버프 회피 표', 20), ('지속시간 감소', 20), ('남는 지속시간', 20)], 'ipppp',
         [(n, gap['avoidChanceByGap'][n]/1000, gap['debuffAvoidChanceByGap'][n]/1000,
           gap['debuffDurationReductionByGap'][n]/1000, 1-gap['debuffDurationReductionByGap'][n]/1000)
          for n in range(101)])
    book.define_name('GapTable', "='차이표'!$A$5:$A$105")
    book.define_name('AvoidTable', "='차이표'!$B$5:$B$105")

    def targets(row, name, index, hint, raw, seconds, more, kinds, root=1, league=False, fixed=False):
        cols = [(index, 15), ('최대 HP', 19), ('적 공격력', 17), ('방어력', 14), ('회피', 11),
                ('현재 적중', 13), ('비교 적중', 13), ('현재 최종 보너스' if league else '부족 명중', 15),
                ('비교 시 증감', 15), ('추가 관통 효과', 16)]
        if league:
            cols += [('비교 최종 보너스', 16), ('15% 필요 명중', 16)]
        ev = [v[4] for v in raw]
        assert ev == sorted(ev)
        last = len(raw) + 4
        home.write_url(row, 0, "internal:'" + name + "'!A1", link, name)
        home.write(row, 1, index, body[row % 2, 't'])
        for j, key, a in [(2, 'MyAcc', acc), (3, 'AltAcc', alt)]:
            ref = f"'{name}'!$E$5:$E$" + str(last)
            idx = f"'{name}'!$A$5:$A$" + str(last)
            value = next((v[0] for v in reversed(raw) if v[4] <= a), '없음')
            # An exact lookup still works if the user reorders the target sheet.
            match = f'MATCH(SMALL({ref},COUNTIF({ref},"<="&{key})),{ref},0)'
            home.write_formula(row, j, f'=IFERROR(INDEX({idx},{match}),"없음")',
                               body[row % 2, 't'], value)
        adjustment = '고정 1' if fixed else ('세제곱근' if root == 3 else '일반')
        for j, v in enumerate([ev[0], ev[-1], seconds, adjustment], 4):
            home.write(row, j, v, body[row % 2, 't'])
        rows = []
        for r, (key, hp, atk, d, e, *data) in enumerate(raw, 5):
            def hit(ref, a):
                return (f'=1-INDEX(AvoidTable,MATCH(MAX(0,MIN(100,E{r}-{ref})),GapTable,0))',
                        1 - gap['avoidChanceByGap'][min(100, max(0, e-a))]/1000)
            now, test = hit('MyAcc', acc), hit('AltAcc', alt)
            if league:
                def bonus(ref, a):
                    return (f'=MIN(30,MAX(0,{ref}-E{r}))*0.005', min(30, max(0, a-e)) * .005)
                h, k = bonus('MyAcc', acc), bonus('AltAcc', alt)
                data = [k, e+30] + data
                delta = (f'=G{r}*(1+K{r})/(F{r}*(1+H{r}))-1', test[1]*(1+k[1])/now[1]/(1+h[1])-1)
            else:
                h = (f'=MAX(0,E{r}-MyAcc)', max(0, e-acc))
                delta = (f'=G{r}/F{r}-1', test[1]/now[1]-1)
            after = min(.999, pierce + (1-pierce)*extra)
            effect = None if fixed else (
                f'=((6000+D{r}*(1-MyPierce))/(6000+D{r}*(1-MIN(0.999,MyPierce+(1-MyPierce)*AddPierce))))^(1/{root})-1',
                ((6000+d*(1-pierce))/(6000+d*(1-after)))**(1/root)-1)
            rows.append([key, hp, atk, d, e, now, test, h, delta, effect] + data)
        ws = grid(name, hint, cols+more, 'thhiipp' + ('pddpi' if league else 'idd') + kinds, rows, True)
        ws.conditional_format(f'F5:G{last}', {'type':'cell','criteria':'<','value':1,'format':warn})

    targets(7, '토벌전', '티어 ID', '기본 티어 값입니다. 처치 후 방어력 효과와 다운은 별도로 적용하세요. 길드 마스터리 62가 다운 시간을 최대 3초 연장합니다.',
            [(r['tier'], r['hp'], r['attack'], r['defense'], r['evasion'], r['accuracy']) for r in gb['tierStats']],
            '50초', [('적 명중', 14)], 'i')
    for m, name in enumerate(['대항 보스', '대항 소환수']):
        hint = ('등장 시 회피 +20과 방어력 −9,000을 반영했습니다. 회피는 0.8초 간격으로 감소합니다.' if m else
                '소환수가 사라지면 보스가 대상이 되고 최대 HP의 60% 보호막을 얻습니다. 명중 감소 효과는 입력값에서 차감하세요.')
        targets(8+m, name, '보스 처치 수', hint,
                [(v['killCount'], v['minionHp' if m else 'bossHp'], v['minionAttack' if m else 'bossAttack'],
                  v['minionDefenseAfterStart' if m else 'defense'], v['minionInitialEvasion' if m else 'evasion'],
                  v['tier'], v['accuracy']) for v in gl['tierStats']], '35초', [('티어 ID', 14), ('적 명중', 13)], 'ti', league=True)
    for m, name in enumerate(['수련 일반', '수련 특수']):
        targets(10+m, name, '등장 순번', '허수아비별 등장 순번을 기준으로 봅니다. 일반 처치 30회마다 +2초 조건이 있고, 특수 허수아비에는 피해 1 고정 효과가 있습니다.',
                [(v['spawnNo'], v['hp'], None, v['defense'], v['evasion'], v['score'], v['hpRatioRaw'])
                 for v in gt['spawnStats'] if v['group'] == ('special' if m else 'normal')],
                '90초', [('처치 점수', 15), ('HP 비율 원값', 20)], 'ii', root=3, fixed=bool(m))
    targets(12, '현상수배', '단계', '불꽃 늑대의 HP가 50% 미만일 때 방어력과 공격력이 변합니다. 추가 관통 효과는 전반부 기준입니다. 매 5단계에 적 데미지 증가 패시브가 있습니다.',
            [(r['level'], r['hp'], r['attack'], r['defense'], r['evasion'], r['clearScore'], r['defenseBelowHalf'],
              r['attackBelowHalf'], r['creature']) for r in fw['levels']], '120초',
            [('클리어 점수', 15), ('후반 방어력', 15), ('후반 공격력', 18), ('개체 ID', 13)], 'iihi')
    targets(13, '챕터 보스', '스테이지', '서버 화면의 단축 표기와 차이가 있을 수 있습니다. 방어력·적 명중·회피는 기존 50행과 일치합니다.',
            [(r['stage'], r['bossHp'], r['attack'], r['defense'], r['evasion'], r['accuracy'], r['timeLimitMs']//1000)
             for r in chapters], '30~70초', [('적 명중', 14), ('제한 시간(초)', 16)], 'ii')

    def label(k):
        fallback = {'BossDownExtraMs':'다운 연장(ms)', 'RunSpeedMmsR':'이동 속도 비율',
                    'MaxHpR':'최대 HP 비율', 'DefenceR':'방어력 비율'}
        return s['stats'].get(k, {}).get('name', fallback.get(k, k))

    grid('길드 스킬', '같은 스킬은 보유 레벨 한 행만 사용하세요. 일반 스탯은 이미 스탯창에 반영된 경우 중복 가산하지 않습니다.',
         [('구분', 13), ('ID', 10), ('레벨', 10), ('효과', 29), ('원값', 11), ('적용 구분', 18),
          ('해금 기준', 19), ('필요 수치', 16), ('길드 레벨', 13), ('기술 ID', 16)], 'ttitittiit',
         [(title, v['id'], v['level'], label(v['stat']), v['raw'],
           {'StatData':'일반 스탯', 'InfernoWolf':'현상수배 전용', 'GuildBoss':'토벌전 전용'}[v['scope']],
           {'wolfMaxStage':'개인 최고 단계', 'guildWolfScore':'길드 늑대 점수'}.get(v.get('thresholdType')),
           v.get('threshold'), v.get('reqGuildLevel'), v.get('skill'))
          for title, group in [('길드원', 'member'), ('마스터리', 'mastery')] for v in g['guildSkills'][group]])
    grid('대항 순위', '드래곤 워로드 대항전의 개인 순위별 길드 포인트입니다. 동점 처리와 실제 순위는 참가자 기록이 필요합니다.',
         [('개인 순위', 20), ('최소 점수', 20), ('길드 포인트', 22), ('티어 ID', 20)], 'iiit',
         [(v['minVisualRank'], v['minScore'], v['tierPoint'], v['tierIndex']) for v in gl['rankTiers']])
    grid('점수 구간', '획득 점수 변환에 쓰이는 구간입니다. 마지막 행에는 상한이 없습니다. 실제 타격 피해에 적용하지 않습니다.',
         [('구간', 14), ('토벌전 상한', 22), ('토벌전 근 지수', 18), ('대항전 상한', 22), ('대항전 근 지수', 18)], 'ienen',
         [(i, a['limit'], a['root'], b['limit'], b['root']) for i, (a,b) in enumerate(zip(gb['scoreSteps'], gl['scoreSteps']), 1)])
    grid('능력치', '비율 원값 1,000은 100%입니다. 빈 상한은 표에 명시된 값이 없는 경우입니다. 내부 명칭의 한글 설명은 계산용입니다.',
         [('ID', 10), ('키', 38), ('설명', 32), ('원단위', 13), ('기본값', 12), ('상한', 12), ('누적 기준', 12), ('계산 필드', 24)], 'itttiiit',
         [(r['id'], k, r['name'], r['unit'], r.get('viperBase'), r.get('maxRaw'), r.get('stackBaseRaw'), r.get('field'))
          for k, r in s['stats'].items()])
    grid('PvP', '레벨별 보정입니다. 배율에 2배가 포함됩니다. 월드 아레나는 아레나와 같은 레벨 열을 사용합니다.',
         [('레벨', 13), ('아레나·월드', 22), ('콜로세움', 18), ('아레나 원값', 18), ('콜로세움 원값', 18)], 'ixxii',
         [(r['level'], r['arena']/p['factorScale'], r['colosseum']/p['factorScale'], r['arena'], r['colosseum'])
          for r in p['levelFactors']])
    for j, text in enumerate(['현재·비교 적중은 일반 명중 판정 대상입니다. 비교 시 증감은 명중만 바꾼 1타 기댓값의 변화입니다. 대항전에는 명중 우위 보너스를 포함합니다.',
                              '추가 관통 효과는 별도 옵션 한 줄을 더한 결과입니다. 기본 방어력과 수련장 세제곱근을 반영합니다. 고정 피해에는 표시하지 않습니다.',
                              '표의 마지막 구간은 명중 기준입니다. 클리어 가능한 단계는 캐릭터의 실제 피해, 동료, 패턴 대응과 남은 시간에 따라 달라집니다.'], 15):
        home.merge_range(j, 0, j, 7, text, note)
        home.set_row(j, 30)
    for j, name in enumerate(['차이표', '길드 스킬', '대항 순위', '점수 구간', '능력치', 'PvP']):
        home.write_url(19, j, "internal:'" + name + "'!A1", link, name)
    book.close()


if __name__ == '__main__':
    data = validate()
    if '--check' not in sys.argv:
        build(*data)
    print('OK', CLIENT)
