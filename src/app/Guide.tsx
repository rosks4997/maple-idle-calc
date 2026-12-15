// 처음 쓰는 사람용 단계별 입력 (Codex 설계안 5장). 기존 탭 화면을 단계마다 그대로 씀.
// 순서는 설계안과 다르게 동료·유물을 스탯보다 먼저: 스탯을 적는 순간 지금 연결된 동료·유물을 '스탯창에 든 것'으로 기억해서
// (Character setStats → relicsAt·teamAt·basis), 먼저 넣어 두면 '스탯창을 어떤 상태로 적었나' 따로 확인할 필요가 없음.
// ponytail: 진행 단계는 화면 상태만 (새로 고치면 닫힘, 입력값은 저장됨). 이어 하기가 필요해지면 settings에 단계 저장
import { Suspense, lazy } from 'react'
import { activeId, findPreset, type CompanionPreset, type SkillPreset, type StatsData, type StoreData } from '../state/store'
import type { Tab } from './navigation'
import Summary from './Summary'
import Character from '../tabs/setup/Character'
import Companions from '../tabs/setup/Companions'
import Relics from '../tabs/setup/Relics'
import { Button, Card, Fold } from './ui'
import { equippedRelics } from '../calc/worth'

const Skills = lazy(() => import('../tabs/setup/Skills'))
export const GUIDE_STEPS = ['기본 정보', '동료·유물', '스탯 입력', '스킬', '결과'] as const

interface Props { store: StoreData; update: (fn: (d: StoreData) => void, label?: string) => void; step: number; setStep: (n: number) => void; done: (to?: Tab) => void }

export default function Guide({ store, update, step, setStep, done }: Props) {
  const p = { store, update }
  const stats = findPreset<StatsData>(store, 'stats', activeId(store, 'stats'))
  const nSkills = (findPreset<SkillPreset>(store, 'skill', activeId(store, 'skill')).data.slots ?? []).filter(Boolean).length
  const comp = findPreset<CompanionPreset>(store, 'companion', activeId(store, 'companion')).data
  const nComp = [comp.main, ...comp.subs].filter(Boolean).length
  const nRelic = equippedRelics(store, stats.links?.relic ?? '').length
  const last = GUIDE_STEPS.length - 1
  // 결과 단계: 입력한 것 / 안 한 것, 누르면 그 단계로
  const checks: [boolean, string, number][] = [
    [!!stats.data.attack, stats.data.attack ? '스탯 입력함' : '스탯 미입력 (결과가 안 나와요)', 2],
    [nSkills > 0, nSkills ? `스킬 ${nSkills}개` : '스킬 미입력 (기본 공격만으로 계산 중)', 3],
    [nComp > 0, nComp ? `동료 ${nComp}명` : '동료 미입력', 1],
    [nRelic > 0, nRelic ? `유물 ${nRelic}개` : '유물 미입력', 1],
  ]

  return (
    <div className="stack guide">
      <div className="guide-head">
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <div className="grow"><small>{step + 1} / {GUIDE_STEPS.length}</small><h2>{GUIDE_STEPS[step]}</h2></div>
          <Button size="sm" variant="ghost" onClick={() => done()}>나중에 하기</Button>
        </div>
        <div className="guide-bar"><i style={{ width: `${(step + 1) / GUIDE_STEPS.length * 100}%` }} /></div>
        <ol className="guide-steps">
          {GUIDE_STEPS.map((s, i) => <li key={s}><button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>{s}</button></li>)}
        </ol>
      </div>

      {step === 0 && <>
        <p className="hint">직업·레벨·진행 스테이지를 넣어 주세요.</p>
        <Character {...p} part="profile" />
      </>}
      {step === 1 && <>
        <p className="hint">게임에서 지금 낀 동료·유물을 넣어 주세요. 다음 단계에서 적는 스탯창에 이 동료·유물 효과가 들어 있다고 보고 계산해요. 없거나 나중에 넣을 거면 건너뛰어도 돼요.</p>
        <Fold title={`동료${nComp ? ` · ${nComp}명` : ''}`}><div className="stack"><Companions {...p} /></div></Fold>
        <Fold title={`유물${nRelic ? ` · ${nRelic}개` : ''}`}><div className="stack"><Relics {...p} /></div></Fold>
      </>}
      {step === 2 && <>
        <p className="hint">게임 스탯창을 그대로 옮겨 주세요. 'AI로 입력'은 프롬프트를 복사해 쓰는 AI에 스탯창 사진과 같이 보내고, 답을 붙여 넣는 방식이에요. 공격력·스탯 묶음만 넣어도 결과가 나와요.</p>
        <Character {...p} part="stats" />
      </>}
      {step === 3 && <>
        <p className="hint">게임에서 쓰는 스킬 칸을 그대로 넣어 주세요. 앞 칸부터 쿨마다 쓴다고 보고 계산해요. 안 넣으면 기본 공격만으로 계산해요.</p>
        <Suspense fallback={<p className="hint">스킬 자료 불러오는 중…</p>}><Skills {...p} /></Suspense>
      </>}
      {step === last && <>
        <Summary store={store} onOpen={() => done('보스')} onEmpty={() => setStep(2)} />
        <Card title="계산에 쓴 세팅" sub="누르면 그 단계로 가서 고칠 수 있어요">
          <div className="stack" style={{ gap: 4 }}>
            {checks.map(([ok, text, to]) => <button key={text} type="button" className="kv guide-check" data-ok={ok || undefined} onClick={() => setStep(to)}>
              <span>{ok ? '✓' : '·'} {text}</span><span className="hint">{GUIDE_STEPS[to]} ›</span>
            </button>)}
          </div>
        </Card>
      </>}

      <div className="guide-foot">
        {step > 0 && <Button variant="ghost" onClick={() => setStep(step - 1)}>이전</Button>}
        {step < last
          ? <Button variant="primary" className="grow" onClick={() => setStep(step + 1)}>{step === 1 && !nComp && !nRelic ? '건너뛰기' : `다음 · ${GUIDE_STEPS[step + 1]}`}</Button>
          : <>
            <Button variant="primary" className="grow" onClick={() => done('보스')}>보스 상세 보기</Button>
            <Button onClick={() => done('성장 추천')}>성장 추천</Button>
            <Button variant="ghost" onClick={() => done('홈')}>홈으로</Button>
          </>}
      </div>
    </div>
  )
}
