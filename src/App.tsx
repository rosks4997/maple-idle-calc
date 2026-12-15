import { Suspense, lazy, memo, useEffect, useRef, useState, type ReactNode } from 'react'
import { brokenData, dropBroken, findPreset, hasSaved, load, parse, save, type GearPreset, type Preset, type StatsData, type StoreData } from './store'
import { listRevs, useSync, type Rev } from './sync'
import Character from './tabs/Character'
import Companions from './tabs/Companions'
import Relics from './tabs/Relics'
import Scrolls from './tabs/Scrolls'
import Summary from './Summary'
import { Button, FileButton, Fold, Icon, Sheet, Tabs, type IconName } from './ui'
import Help from './Help'
import Home from './tabs/Home'
import Growth from './tabs/Growth'
import { bossWorth, setupJob } from './worth'

// 장비 자료(1MB)는 장비 탭을 열 때만 받음
const Gear = lazy(() => import('./tabs/Gear'))
const Ability = lazy(() => import('./tabs/Ability'))
const Skills = lazy(() => import('./tabs/Skills'))
const Boss = lazy(() => import('./tabs/Boss'))
const Leveling = lazy(() => import('./tabs/Leveling'))

const TABS = ['홈', '보스', '성장 추천', '캐릭터', '스킬', '장비', '주문서', '어빌리티', '동료', '유물', '레벨업'] as const
type Tab = (typeof TABS)[number]
// 하단 메뉴 5개 = 묻는 것별: 지금 상태 / 깰 수 있나 / 이 장비 써도 되나 / 뭘 올릴까 / 입력. 묶음 안은 위쪽 작은 탭
const GROUPS = [
  { id: '홈', icon: 'home', tabs: ['홈'] },
  { id: '보스', icon: 'flag', tabs: ['보스'] },
  { id: '장비', icon: 'gem', tabs: ['장비', '주문서'] },
  { id: '성장', icon: 'spark', tabs: ['성장 추천', '어빌리티', '레벨업'] },
  { id: '내 정보', icon: 'user', tabs: ['캐릭터', '스킬', '동료', '유물'] },
] as const satisfies readonly { id: string; icon: IconName; tabs: readonly Tab[] }[]
const groupOf = (t: Tab) => GROUPS.find(g => (g.tabs as readonly Tab[]).includes(t))!
const TAB_KEY = 'maple-idle-calc:tab'
// 공유판 (npm run build:share): NAS 동기화·개인 백업 없이 이 기기 저장소만 씀
const SHARE = import.meta.env.MODE === 'share'

// 숨은 탭은 다시 그리지 않음: 입력할 때마다 안 보이는 탭의 시뮬·분석까지 다시 돌던 것 (I02). 다시 열면 최신 값으로 그림
const Pane = memo(({ node }: { node: ReactNode; on: boolean }) => <>{node}</>, (_, next) => !next.on)

export default function App() {
  // 첫 방문이거나 스탯을 한 번도 안 넣은 상태면 NAS 개인 백업으로 시작
  const [firstVisit] = useState(() => !hasSaved() || load().presets.stats.every(p => !(p.data as { attack?: number }).attack))
  const [store, setStore] = useState<StoreData>(load)
  const [tab, setTabState] = useState<Tab>(() => {
    try { const t = localStorage.getItem(TAB_KEY); if (TABS.includes(t as Tab)) return t as Tab } catch { /* 저장소 막힘 */ }
    return '홈'
  })
  // 한 번 연 탭은 숨겨 두기만 해서 하위 탭·선택·스크롤이 유지됨
  const [opened, setOpened] = useState<Tab[]>([tab])
  const [scrollY] = useState(() => new Map<Tab, number>())
  const setTab = (t: Tab) => {
    scrollY.set(tab, window.scrollY)
    setTabState(t)
    setOpened(o => o.includes(t) ? o : [...o, t])
    try { localStorage.setItem(TAB_KEY, t) } catch { /* 저장소 막힘 */ }
    requestAnimationFrame(() => window.scrollTo(0, scrollY.get(t) ?? 0))
  }
  // 묶음마다 마지막으로 본 작은 탭
  const [lastIn] = useState(() => new Map<string, Tab>())
  const openGroup = (id: string) => { const g = GROUPS.find(x => x.id === id)!; setTab(lastIn.get(id) ?? g.tabs[0]) }
  const group = groupOf(tab)
  lastIn.set(group.id, tab)
  // 불러오기 후 탭 내부 상태(선택 프리셋 등) 초기화용
  const [generation, setGeneration] = useState(0)
  const [help, setHelp] = useState(false)

  // 저장이 안 되면(저장소 막힘·꽉 참) 위에 알림. 못 읽어서 따로 보관한 원본이 있으면 내려받기 알림
  const [saveFail, setSaveFail] = useState(false)
  useEffect(() => { const ok = save(store); setSaveFail(!ok) }, [store]) // eslint-disable-line react/set-state-in-effect -- 저장소(바깥 시스템) 결과
  const [broken, setBroken] = useState(brokenData)
  const download = (text: string, name: string) => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    Object.assign(document.createElement('a'), { href: url, download: name }).click()
    URL.revokeObjectURL(url)
  }
  // 되돌리기 한 단계: label을 준 변경(적용·삭제·초기화 등)만 직전 상태를 들고 아래에 토스트로. 다른 편집을 하면 사라짐 (되돌리면 그 편집까지 지워져서, A18)
  const [undo, setUndo] = useState<{ label: string; prev: StoreData } | null>(null)
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 10000); return () => clearTimeout(t) }, [undo])
  // 데이터 통째 교체(서버 받기·파일 불러오기·되돌리기): 탭 상태 초기화, 되돌리기 토스트는 무효 (A18)
  const replaceAll = (d: StoreData) => { setStore(d); setGeneration(g => g + 1); setUndo(null) }
  const sync = useSync(store, replaceAll)
  // 사용자가 직접 고쳤는지: 첫 방문 개인 백업이 늦게 와도 입력을 덮지 않게 (A19)
  const edited = useRef(false)
  const [revs, setRevs] = useState<Rev[] | null>(null)

  // NAS 배포본에만 있는 개인 데이터(private/). 없으면 공개 데이터만 사용.
  // 동기화 서버에 데이터가 있으면 그게 원본 → 예전 개인 백업(my-store.json)은 안 씀.
  // (새 기기에서 서버 데이터를 받은 뒤 백업으로 바꿔치기 → 편집으로 올라가 서버를 덮어쓴 문제, 2026-12-14)
  // 서버가 없을 때만: 첫 방문이면 개인 백업으로 시작한 뒤, 명중표를 채운다 (순서 중요: 백업이 settings를 덮어씀).
  useEffect(() => {
    if (SHARE) return
    const json = (name: string) => fetch(`private/${name}`).then(r => r.json()).catch(() => null)
    ;(async () => {
      const remote = await fetch('api/store', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
      const mine = remote?.data ? null : await json('my-store.json')
      if (mine && firstVisit && !edited.current) replaceAll(parse(JSON.stringify(mine)))
      // 개인 백업의 장비 프리셋 중 아직 안 받은 것을 추가 (한 번 받은 건 지워도 다시 안 생김)
      else if (mine?.gear) {
        const cur = load()
        const fresh = parse(JSON.stringify(mine))
        const seen = cur.settings.seenGearPresets ?? []
        const add = fresh.presets.gear.filter(p => !seen.includes(p.id) && !cur.presets.gear.some(q => q.id === p.id))
        if (add.length) {
          const items = (p: { data: unknown }) => JSON.stringify(Object.entries(p.data as GearPreset).map(([k, v]) => [k, v.item]).sort())
          setStore(s => {
            // 예전 자동 채움으로 생긴 '기본'이 백업 프리셋과 같은 장비면 버림
            const keep = s.presets.gear.filter(q => Object.keys(q.data as object).length && !add.some(p => items(p) === items(q)))
            return {
              ...s, gear: Object.keys(s.gear ?? {}).length ? s.gear : fresh.gear,
              presets: { ...s.presets, gear: [...keep, ...add] },
              settings: { ...s.settings, seenGearPresets: [...seen, ...add.map(p => p.id)] },
            }
          })
          setGeneration(g => g + 1)
        }
      }
      // 백업의 스탯 프리셋 연결(동료·유물·장비)을 연결 없는 같은 프리셋에 채움
      const links = new Map<string, Preset['links']>((mine?.presets?.stats ?? []).filter((p: Preset) => p.links).map((p: Preset) => [p.id, p.links]))
      if (links.size && load().presets.stats.some(p => links.has(p.id) && !p.links))
        setStore(s => ({ ...s, presets: { ...s.presets, stats: s.presets.stats.map(p => p.links || !links.has(p.id) ? p : { ...p, links: links.get(p.id) }) } }))
      // 백업의 스킬 레벨 추가분을 아직 안 적은 같은 프리셋에 채움 (폰에서 고친 스탯은 그대로)
      const bon = new Map<string, number[]>((mine?.presets?.stats ?? []).filter((p: Preset<StatsData>) => p.data?.skillBonus).map((p: Preset<StatsData>) => [p.id, p.data.skillBonus!]))
      if (bon.size && load().presets.stats.some(p => bon.has(p.id) && !(p.data as StatsData).skillBonus))
        setStore(s => ({ ...s, presets: { ...s.presets, stats: s.presets.stats.map(p => (p.data as StatsData).skillBonus || !bon.has(p.id) ? p : { ...p, data: { ...(p.data as StatsData), skillBonus: bon.get(p.id) } }) } }))
      // 백업에서 스탯 값을 새로 옮겨 적은 프리셋(rev가 다름)은 값만 덮어씀. 기준(basis)은 지움 — 새 스탯 기준으로 다시 저장
      const revs = (mine?.presets?.stats ?? []).filter((p: Preset) => p.rev) as Preset[]
      if (revs.some(r => load().presets.stats.find(p => p.id === r.id)?.rev !== r.rev))
        setStore(s => ({ ...s, presets: { ...s.presets, stats: [
          ...s.presets.stats.map(p => { const r = revs.find(x => x.id === p.id); return r && p.rev !== r.rev ? { ...p, data: r.data, rev: r.rev, basis: undefined } : p }),
          ...revs.filter(r => !s.presets.stats.some(p => p.id === r.id)),
        ] } }))
    })()
  }, [firstVisit])

  const update = (fn: (d: StoreData) => void, label?: string) => {
    setUndo(label ? { label, prev: store } : null)
    edited.current = true
    sync.touch()
    setStore(prev => { const d = structuredClone(prev); fn(d); return d })
  }
  setupJob(store) // 직업 주·부스탯 코드 (장비·잠재 옵션 해석이 씀)
  const props = { store, update }
  // 캐릭터 탭에서 스탯 프리셋이나 그 연결(스킬·장비 등)을 바꾸면 다른 탭은 연결된 프리셋으로 다시 열림
  const key = `${generation}-${store.settings.activeStats ?? ''}-${JSON.stringify(findPreset(store, 'stats', store.settings.activeStats ?? '').links ?? {})}`
  const pane = (id: Tab, node: ReactNode) => opened.includes(id) &&
    <div key={id} className="stack pane" style={tab === id ? undefined : { display: 'none' }}><Pane on={tab === id} node={node} /></div>
  // 화면 맨 아래 백업 칸을 열고 거기로 (긴 화면에서 찾기 어려워서)
  const openBackup = () => {
    const el = document.getElementById('backup') as HTMLDetailsElement | null
    if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
  }
  const tryRun = (fn: () => void) => { try { fn() } catch (err) { alert((err as Error).message) } }

  return (
    <div className="app">
      <header className="app-header">
        <span className="logo"><Icon name="leaf" size={20} /></span>
        <div><h1>계산기</h1><small>메이플 키우기</small></div>
        <Button size="sm" variant="ghost" style={{ marginLeft: 'auto' }} onClick={openBackup}>백업</Button>
        <Button size="sm" variant="ghost" onClick={() => setHelp(true)}>도움말</Button>
      </header>
      {undo && <div className="toast" role="status">{undo.label}
        <Button size="sm" variant="ghost" onClick={() => { replaceAll(undo.prev); sync.touch() }}>되돌리기</Button></div>}
      <Sheet open={help} onClose={() => setHelp(false)} title="도움말"><Help /></Sheet>
      <Tabs tabs={GROUPS} value={group.id} onChange={openGroup} />
      {tab !== '홈' && <Summary store={store} onOpen={() => setTab('보스')} onEmpty={() => setTab('캐릭터')} />}
      {group.tabs.length > 1 && <div className="seg sub-tabs" role="tablist">
        {group.tabs.map(t => <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}
      </div>}
      {saveFail && <div className="notice sticky" role="alert">이 브라우저에 저장이 안 되고 있어요 (저장소가 막혔거나 꽉 참). 창을 닫으면 입력이 사라지니 파일로 받아 두세요.
        <div className="row"><Button size="sm" onClick={() => download(JSON.stringify(store), `maple-idle-calc-백업-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`)}>지금 백업 받기</Button>
          <Button size="sm" variant="ghost" onClick={() => setSaveFail(!save(store))}>다시 저장</Button></div></div>}
      {broken && <div className="notice stack">
        <span>저장된 데이터를 읽지 못해 새로 시작했어요. 원래 데이터는 따로 보관해 뒀어요.</span>
        <div className="row">
          <Button size="sm" onClick={() => download(broken, `maple-idle-calc-원본-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json`)}>원래 데이터 내려받기</Button>
          <Button size="sm" variant="ghost" onClick={() => { if (confirm('보관해 둔 원래 데이터를 지울까요? 되돌릴 수 없어요.')) { setBroken(dropBroken()); setSaveFail(!save(store)) } }}>지우기</Button>
        </div>
      </div>}
      {sync.state.status === 'conflict' && (
        <div className="notice stack">
          <b>다른 기기에서도 바뀌었어요</b>
          <small>이 기기에서 고친 것과 다른 기기(NAS에 저장된 것) 중 하나를 고르세요. 고르지 않은 쪽은 사라져요.</small>
          <div className="row">
            <Button onClick={sync.takeRemote}>다른 기기 것 받기</Button>
            <Button variant="ghost" onClick={sync.keepLocal}>이 기기 것 올리기</Button>
          </div>
        </div>
      )}

      <div className="stack">
        {pane('홈', <Home store={store} go={setTab} openBackup={openBackup} />)}
        {pane('성장 추천', <Growth {...props} go={setTab} />)}
        {pane('캐릭터', <Character key={generation} {...props} goBoss={() => setTab('보스')} />)}
        {pane('동료', <Companions key={key} {...props} />)}
        {pane('유물', <Relics key={key} {...props} />)}
        {pane('주문서', <Scrolls key={key} {...props} />)}
        {pane('장비', <Suspense fallback={<p className="hint">장비 자료 불러오는 중…</p>}><Gear key={key} {...props} toScrolls={() => setTab('주문서')} /></Suspense>)}
        {pane('어빌리티', <Suspense fallback={<p className="hint">어빌리티 자료 불러오는 중…</p>}><Ability key={key} {...props} /></Suspense>)}
        {pane('레벨업', <Suspense fallback={<p className="hint">불러오는 중…</p>}><Leveling key={key} {...props} /></Suspense>)}
        {pane('보스', <Suspense fallback={<p className="hint">보스 시뮬 불러오는 중…</p>}><Boss key={key} {...props} goStats={() => setTab('캐릭터')} /></Suspense>)}
        {pane('스킬', <Suspense fallback={<p className="hint">스킬 자료 불러오는 중…</p>}><Skills key={key} {...props} /></Suspense>)}

        {SHARE && <Fold title="자료 출처 · 안내">
          <div className="stack hint">
            <p>비공식 팬 계산기예요. 게임사가 운영하거나 보증하지 않아요. 게임 명칭·이미지·상표 등의 권리는 각 권리자(넥슨)에게 있어요.</p>
            <p>수치와 이미지는 현재 서비스 중인 라이브 클라이언트(1.19.0)를 분석해 정리했어요. 서버 데이터는 다루지 않고, 아직 공개되지 않은 콘텐츠는 넣지 않았어요.</p>
            <p>계산은 참고용이에요. 실제 게임 결과와 다를 수 있어요. 바이퍼는 게임과 대조했고, 다른 직업은 스킬 자료를 그대로 해석한 검증 전 결과예요.</p>
            <p>입력한 값은 이 기기(브라우저)에만 저장돼요. 다른 기기로 옮기려면 아래 백업의 내보내기·불러오기를 쓰세요.</p>
          </div>
        </Fold>}
        <Fold id="backup" title="백업 (기기 간 옮기기)">
          {!SHARE && <p className="hint">기기 동기화: {sync.state.status === 'off' ? '꺼짐 (NAS 저장 서버에 연결 안 됨)' : sync.state.status === 'saving' ? '저장 중…'
            : sync.state.status === 'conflict' ? '고르기 기다리는 중' : `켜짐${sync.state.at ? ` · ${new Date(sync.state.at).toLocaleTimeString()} 확인` : ''}`}</p>}
          <div className="row">
            <Button onClick={() => download(JSON.stringify(store, null, 1), 'maple-idle-calc.json')}>내보내기</Button>
            <FileButton onFile={text => tryRun(() => {
              const data = parse(text)
              // 바꾸기 전에 계산이 되는지 확인 (안 되면 지금 데이터 그대로)
              try { bossWorth(structuredClone(data)) } catch { throw new Error('이 파일로는 계산이 안 돼요. 지금 데이터는 그대로 둘게요.') }
              if (confirm('현재 데이터를 불러온 파일로 바꿀까요?')) { edited.current = true; sync.touch(); replaceAll(data) }
            })}>불러오기</FileButton>
            {sync.state.status !== 'off' && <Button variant="ghost" onClick={() => listRevs().then(setRevs)}>이전 판</Button>}
          </div>
          {revs && <div className="stack">
            {revs.length === 0 && <small className="hint">저장된 판이 없어요.</small>}
            {revs.slice(0, 30).map((r, i) => (
              <div key={r.rev} className="row" style={{ justifyContent: 'space-between' }}>
                <small>{r.rev}판 · {r.at.replace('T', ' ').slice(5, 16)}{i === 0 ? ' (지금)' : ''}</small>
                {i > 0 && <Button size="sm" variant="ghost" onClick={() => {
                  if (confirm(`${r.rev}판으로 되돌릴까요? 지금 상태도 기록에 남아 다시 돌아올 수 있어요.`)) { sync.restore(r.rev); setRevs(null) }
                }}>되돌리기</Button>}
              </div>
            ))}
          </div>}
        </Fold>
      </div>
    </div>
  )
}
