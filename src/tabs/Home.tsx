// 홈: 지금 상태(최고 클리어) + 내 캐릭터 요약 + 목표 보스 판정·효율 좋은 옵션 + 지금 해볼 것 + 바로가기.
// 무거운 계산(목표 보스·옵션 효율)은 워커에서 (src/calc.ts homeOf). 여기선 가벼운 것(전투력 식)만.
import { powerText } from '../engine/combatPower'
import { jobData, DEFAULT_JOB, statName } from '../engine/jobs'
import { activeId, findPreset, type SkillPreset, type StatsData, type StoreData } from '../store'
import Summary from '../Summary'
import { Bars, Button, Card } from '../ui'
import { useCalc } from '../useCalc'
import { powerOf, targetStage } from '../worth'
import { pctOf } from './SimCharts'

export type Go = (tab: '보스' | '성장 추천' | '캐릭터' | '스킬' | '장비' | '주문서' | '어빌리티' | '동료' | '유물' | '레벨업') => void

export default function Home({ store, go, openBackup }: { store: StoreData; go: Go; openBackup: () => void }) {
  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats'))
  const hasStats = !!stats.data.attack
  const skill = findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill'))
  const nSkills = (skill.data.slots ?? []).filter(Boolean).length
  const mpOn = !!stats.data.mp && !stats.data.mp.off
  const D = jobData(store.profile.job ?? DEFAULT_JOB)
  const { res: h, stale } = useCalc('home', store, [store])

  if (!hasStats) return (
    <Card title="내 캐릭터는 어디까지 깰 수 있을까?" sub="스탯창을 옮겨 적으면 챕터 보스를 깰 수 있는지 계산해요">
      <div className="stack">
        <Button variant="primary" onClick={() => go('캐릭터')}>스탯 입력하기 (AI로 입력도 거기서)</Button>
        <Button variant="ghost" onClick={openBackup}>다른 기기 백업 불러오기</Button>
      </div>
    </Card>
  )

  const s = stats.data
  const { power, shown } = powerOf(store, s)
  const linked = (kind: 'companion' | 'relic' | 'gear') => findPreset(store, kind, activeId(store, kind)).name
  const L = (t: string) => t.replace(/STR|DEX/g, m => statName(m === 'STR' ? D.main : D.sub))
  // 결과에 영향을 주는데 아직 안 한 것 — 가장 앞의 하나를 '지금 해볼 것'으로
  const todo: [string, string, Parameters<Go>[0]][] = [
    ...(nSkills ? [] : [['스킬 등록하기', '등록 안 한 스킬은 계산에 안 들어가요. 지금은 기본 공격만으로 계산 중이에요.', '스킬'] as [string, string, Parameters<Go>[0]]]),
    ['추천 스킬 세팅 찾기', '스킬 순서·구성을 바꿔 보며 보스 딜이 가장 큰 세팅을 찾아요 (보스 탭 → 추천 세팅).', '보스'],
  ]
  const [title, why, to] = todo[0]
  const notes = [!mpOn && 'MP 무한으로 계산 중', !s.guild && '길드 스킬 미입력', !nSkills && '스킬 0개'].filter(Boolean)

  return (
    <>
      <Summary store={store} onOpen={() => go('보스')} onEmpty={() => go('캐릭터')} noNext /> {/* 진행도는 아래 목표 보스 카드에 */}

      <Card title={`${D.name} Lv.${store.profile.level}`} sub={`챕터 ${store.profile.chapter}-${store.profile.stage ?? 1} · ${stats.name} 스탯`}
        actions={<Button size="sm" variant="ghost" onClick={() => go('캐릭터')}>고치기</Button>}>
        <div className="stack">
          <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <div className="stat hero"><span>전투력{shown ? '' : ' (계산)'}</span><b>{powerText(power)}</b></div>
            <div className="stat"><span>공격력</span><b>{powerText(s.attack)}</b></div>
          </div>
          <div className="stack" style={{ gap: 4 }}>
            <div className="kv"><span>보스 데미지</span><b>{s.bossDamage}%</b></div>
            <div className="kv"><span>최종 데미지</span><b>{s.finalDamage}%</b></div>
            <div className="kv"><span>크리티컬 확률 · 데미지</span><b>{s.critChance}% · {s.critDamage}%</b></div>
            <div className="kv"><span>방어 관통 · 공격 속도</span><b>{s.piercePower}% · {s.attackSpeed}%</b></div>
          </div>
          <small className="hint">스킬 {skill.name} · 동료 {linked('companion')} · 유물 {linked('relic')} · 장비 {linked('gear')}{notes.length ? ` · ${notes.join(' · ')}` : ''}</small>
        </div>
      </Card>

      <Card title={`목표 보스 ${h?.stage ?? targetStage(store)}`} sub="보스 탭·성장 추천과 같은 보스. 동료 소환은 추천 시점"
        actions={<Button size="sm" variant="ghost" onClick={() => go('보스')}>보스 탭</Button>}>
        {!h ? <p className="hint" style={{ minHeight: 260 }}>계산 중…</p> : <div className={stale ? 'stack stale' : 'stack'} aria-busy={stale}>
          <div className="verdict" data-ok={h.kill != null || undefined}>
            <span>{h.kill != null ? '클리어 예상' : '실패 예상'}</span>
            <b>{h.kill != null ? `약 ${Math.ceil(h.kill)}초` : `HP ${pctOf(1 - h.done)} 남음`}</b>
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
      <Card title="바로가기">
        <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <Button onClick={() => go('장비')}>장비 비교 · 큐브</Button>
          <Button onClick={() => go('주문서')}>주문서 기록</Button>
          <Button onClick={() => go('어빌리티')}>어빌리티 · 용사의 힘</Button>
          <Button onClick={() => go('스킬')}>스킬 세팅</Button>
          <Button onClick={() => go('동료')}>동료</Button>
          <Button onClick={() => go('유물')}>유물</Button>
        </div>
      </Card>
    </>
  )
}
