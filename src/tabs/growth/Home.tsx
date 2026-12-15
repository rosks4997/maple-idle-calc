// 홈: 지금 상태(최고 클리어) + 내 캐릭터 요약(폰) + 목표 보스 도전 전 체크(판정·운 범위·소환 시각·경계 스킬).
// 무거운 계산은 워커에서 (src/calc/calc.ts homeOf).
import { activeId, findPreset, type SkillPreset, type StatsData, type StoreData } from '../../state/store'
import MySetup from '../../app/MySetup'
import Summary from '../../app/Summary'
import { Button, Card } from '../../app/ui'
import { useCalc } from '../../calc/useCalc'
import { targetStage } from '../../calc/worth'
import { hpPct, luckText, pctOf } from '../boss/SimCharts'

import type { Go } from '../../app/navigation'

export default function Home({ store, update, go, openBackup, startGuide }: { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; go: Go; openBackup: () => void; startGuide: () => void }) {
  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats'))
  const hasStats = !!stats.data.attack
  const skill = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill'))
  const nSkills = (skill.data.slots ?? []).filter(Boolean).length
  const { res: h, stale } = useCalc('home', store, [store])

  if (!hasStats) return (
    <Card title="내 캐릭터는 어디까지 깰 수 있을까?" sub="스탯창을 옮겨 적으면 챕터 보스를 깰 수 있는지 계산해요">
      <div className="stack">
        <Button variant="primary" onClick={startGuide}>단계별로 입력하기</Button>
        <div className="row">
          <Button variant="ghost" onClick={() => go('캐릭터')}>직접 입력하기</Button>
          <Button variant="ghost" onClick={openBackup}>백업 불러오기</Button>
        </div>
      </div>
    </Card>
  )

  return (
    <div className="home-grid one">{/* PC: 왼쪽 내 세팅 크게(오른쪽 열 대신), 오른쪽 판정. 폰: 한 단 */}
      <div className="pc-only"><MySetup store={store} update={update} go={go} wide /></div>
      <div className="stack">
      <Summary store={store} onOpen={() => go('보스')} onEmpty={() => go('캐릭터')} noNext /> {/* 진행도는 아래 목표 보스 카드에 */}

      <div className="pc-hide"><MySetup store={store} update={update} go={go} compact /></div>{/* PC는 왼쪽 단에 크게 */}

      {/* 도전 전 체크: 판정 + 직접 칠 때 주의할 것 (소환 시각·70초 경계). 옵션 효율은 성장 추천 탭에 */}
      <Card title={`목표 보스 ${h?.stage ?? targetStage(store)}`} sub="직접 도전하기 전에 볼 것"
        actions={<Button size="sm" variant="ghost" onClick={() => go('보스')}>보스 탭</Button>}>
        {!h ? <p className="hint" style={{ minHeight: 160 }}>계산 중…</p> : <div className={stale ? 'stack stale' : 'stack'} aria-busy={stale}>
          <div className="verdict" data-ok={h.kill != null || undefined}>
            <span>{h.kill != null ? '클리어 예상' : '실패 예상'}</span>
            <b>{h.kill != null ? `약 ${Math.ceil(h.kill)}초` : `HP ${hpPct(1 - h.done)} 남음`}{h.luck && <small className="hint">{luckText(h.luck)}</small>}</b>
            <div className="summary-bar"><i style={{ width: `${Math.min(100, h.done * 100)}%` }} /></div>
            {h.need != null && <div className="kv"><span>딜 더 필요</span><b>+{pctOf(h.need)}</b></div>}
          </div>
          {!nSkills && <><small className="notice">등록한 스킬이 없어 기본 공격만으로 계산 중이에요.</small><Button variant="primary" onClick={() => go('스킬')}>스킬 등록하기</Button></>}
          {h.at != null && <div className="kv"><span>동료 소환</span><b>{h.at / 1000}초</b></div>}
          {h.edge.map(e => <small key={e.name} className="notice">{e.name} {e.late ? `${(e.at / 1000).toFixed(1)}초 도착 → 시간 초과로 빠짐` : `마지막 타격 ${(e.at / 1000).toFixed(1)}초, 여유 ${((h.timeMs - e.at) / 1000).toFixed(1)}초 (밀리면 빠짐)`}</small>)}
          <div className="row">
            <Button onClick={() => go('보스')}>추천 스킬 세팅 찾기</Button>
            <Button variant="ghost" onClick={() => go('성장 추천')}>성장 추천 보기</Button>
          </div>
        </div>}
      </Card>
      </div>
    </div>
  )
}
