// 홈: 지금 상태(최고 클리어) + 내 캐릭터 요약 + 목표 보스 판정·효율 좋은 옵션 + 지금 해볼 것 + 바로가기.
// 무거운 계산(목표 보스·옵션 효율)은 워커에서 (src/calc/calc.ts homeOf). 여기선 가벼운 것(전투력 식)만.
import { jobData, DEFAULT_JOB, statName } from '../../engine/sim/jobData'
import { activeId, findPreset, type SkillPreset, type StatsData, type StoreData } from '../../state/store'
import MySetup from '../../app/MySetup'
import Summary from '../../app/Summary'
import { Bars, Button, Card } from '../../app/ui'
import { useCalc } from '../../calc/useCalc'
import { targetStage } from '../../calc/worth'
import { hpPct, pctOf } from '../boss/SimCharts'

import type { Go } from '../../app/navigation'

export default function Home({ store, update, go, openBackup, startGuide }: { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; go: Go; openBackup: () => void; startGuide: () => void }) {
  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats'))
  const hasStats = !!stats.data.attack
  const skill = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill'))
  const nSkills = (skill.data.slots ?? []).filter(Boolean).length
  const D = jobData(store.profile.job ?? DEFAULT_JOB)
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

  const L = (t: string) => t.replace(/STR|DEX/g, m => statName(m === 'STR' ? D.main : D.sub))
  // 결과에 영향을 주는데 아직 안 한 것 — 가장 앞의 하나를 '지금 해볼 것'으로
  const todo: [string, string, Parameters<Go>[0]][] = [
    ...(nSkills ? [] : [['스킬 등록하기', '등록 안 한 스킬은 계산에 안 들어가요. 지금은 기본 공격만으로 계산 중이에요.', '스킬'] as [string, string, Parameters<Go>[0]]]),
    ['추천 스킬 세팅 찾기', '스킬 순서·구성을 바꿔 보며 보스 딜이 가장 큰 세팅을 찾아요 (보스 탭 → 추천 세팅).', '보스'],
  ]
  const [title, why, to] = todo[0]

  return (
    <>
      <Summary store={store} onOpen={() => go('보스')} onEmpty={() => go('캐릭터')} noNext /> {/* 진행도는 아래 목표 보스 카드에 */}

      <div className="pc-hide"><MySetup store={store} update={update} go={go} compact /></div>{/* PC는 왼쪽 열에 */}


      <Card title={`목표 보스 ${h?.stage ?? targetStage(store)}`} sub="보스 탭·성장 추천과 같은 보스. 동료 소환은 추천 시점"
        actions={<Button size="sm" variant="ghost" onClick={() => go('보스')}>보스 탭</Button>}>
        {!h ? <p className="hint" style={{ minHeight: 260 }}>계산 중…</p> : <div className={stale ? 'stack stale' : 'stack'} aria-busy={stale}>
          <div className="verdict" data-ok={h.kill != null || undefined}>
            <span>{h.kill != null ? '클리어 예상' : '실패 예상'}</span>
            <b>{h.kill != null ? `약 ${Math.ceil(h.kill)}초` : `HP ${hpPct(1 - h.done)} 남음`}</b>
            <div className="summary-bar"><i style={{ width: `${Math.min(100, h.done * 100)}%` }} /></div>
            {h.need != null && <div className="kv"><span>딜 더 필요</span><b>+{pctOf(h.need)}</b></div>}
          </div>
          <b style={{ fontSize: '.95rem' }}>지금 올리면 좋은 옵션 (한 줄 기준)</b>
          <Bars items={h.top.map(x => ({ label: L(x.label), value: x.value }))} />
          <Button onClick={() => go('성장 추천')}>성장 추천 전체 보기</Button>
        </div>}
      </Card>

      <Card title="지금 해볼 것" sub={why}>
        <Button variant="primary" onClick={() => go(to)}>{title}</Button>
      </Card>
    </>
  )
}
