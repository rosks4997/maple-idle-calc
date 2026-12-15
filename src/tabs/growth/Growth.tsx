// 성장 추천: 목표 보스 기준으로 "뭘 먼저 올릴까"를 한 화면에. 계산은 기존 것 재사용 (bossWorth.gain = 옵션 한 줄 효율)
// ponytail: 큐브·어빌리티·용사의 힘 추천은 각 화면에 있어 바로가기만. 서로 다른 재화를 한 점수로 합치지 않음
import bosses from '../../../data/stage-bosses.json'
import { verdict } from '../../calc/combo'
import { defaultAvoidCurve, avoidChance, tableAvoidCurve } from '../../engine/sim/damage'
import { jobData, statName } from '../../engine/sim/jobData'
import { activeId, findPreset, type StatsData, type StoreData } from '../../state/store'
import { Bars, Button, Card, Field, Select } from '../../app/ui'
import { GROWTH_STEPS as STEPS, bossWorth, targetStage } from '../../calc/worth'
import type { Go } from '../../app/navigation'
import { hpPct } from '../boss/SimCharts'


export default function Growth({ store, update, go }: { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; go: Go }) {
  const stage = targetStage(store)
  const boss = bosses.bosses.find(b => b.stage === stage)!
  const D = jobData(store.profile.job)
  const L = (t: string) => t.replace(/STR|DEX/g, m => statName(m === 'STR' ? D.main : D.sub))
  const bw = bossWorth(store, undefined, undefined, undefined, undefined, { noMp: true }) // 재화 쓰는 화면: MP 부족 안 봄
  const gains = bw.sim ? STEPS.map(([key, delta]) => bw.gain(key, delta)) : []
  const ranking = STEPS.map(([, , label], i) => ({ label: L(label), value: gains[i] })).sort((a, b) => b.value - a.value)
  if (!bw.sim) return <Card title="성장 추천"><p className="hint">내 정보 › 캐릭터에 스탯을 넣으면 목표 보스 기준으로 무엇을 먼저 올릴지 보여 줘요.</p>
    <Button onClick={() => go('캐릭터')}>스탯 입력하러 가기</Button></Card>
  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats')).data
  const curve = store.settings.avoidChanceByGap ? tableAvoidCurve(store.settings.avoidChanceByGap) : defaultAvoidCurve
  const miss = avoidChance(stats.accuracy, boss.evasion, curve)
  const vd = verdict(bossWorth(store)) // 클리어 판정은 MP 부족까지 넣은 실제 쪽 (보스 탭과 같게)
  const kill = vd?.kill != null

  return (
    <>
      <Card title="성장 추천" sub="목표 보스 기준. 보스 탭·효율 계산도 같은 보스를 봐요">
        <div className="stack">
          <Field label="목표 보스">
            <Select value={stage} onChange={e => update(d => { d.settings.target = e.target.value })}>
              {bosses.bosses.map(b => <option key={b.stage} value={b.stage}>{b.stage} · 방어 {b.defense} · 회피 {b.evasion}</option>)}
            </Select>
          </Field>
          <div className={kill ? 'notice ok' : 'notice'}>
            <b>{kill ? `클리어 예상 · 약 ${Math.ceil(vd!.kill!)}초` : `HP ${hpPct(1 - (vd?.done ?? 0))} 남음`}</b>
            <small> (동료 소환 기본 시점 기준. 추천 시점·필요량은 보스 탭)</small>
          </div>
          {miss > 0 && <div className="notice">명중 부족: 보스 회피 {boss.evasion}, 빗나갈 확률 {(miss * 100).toFixed(1)}% — 명중부터</div>}
        </div>
      </Card>
      <Card title="옵션 한 줄 효율" sub="한 줄 생기면 목표 보스전 딜 몇 %↑">
        <Bars items={ranking} />
      </Card>
      <Card title="다음에 볼 곳" sub="재화가 달라서 한 점수로 합치지 않고, 각 화면의 추천으로">
        <div className="grid">
          <Button onClick={() => go('보스')}>스킬 세팅 추천 (무료)</Button>
          <Button onClick={() => go('장비')}>큐브 추천</Button>
          <Button onClick={() => go('어빌리티')}>어빌리티 · 용사의 힘</Button>
          <Button onClick={() => go('주문서')}>주문서 전략</Button>
        </div>
      </Card>
    </>
  )
}
