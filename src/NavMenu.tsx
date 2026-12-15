// 전역 메뉴: PC는 왼쪽 메뉴 열(DesktopNav, 화면 높이에 고정), 폰·태블릿은 불투명 하단 고정(MobileNav, 입력·도구는 목록 시트). 스크롤 따라오는 반투명 상단 바는 없앰
import { useEffect, useState } from 'react'
import { NAV_GROUPS, TAB_ICONS, TAB_LABELS, groupOf, type Go, type Tab } from './navigation'
import { Icon, Sheet, type IconName } from './ui'

const PC = '(min-width: 1100px)' // index.css 세 열(메뉴·본문·내 세팅) 기준과 같음
const Link = ({ id, tab, onClick }: { id: Tab; tab: Tab; onClick: () => void }) =>
  <button type="button" className="nav-link" title={TAB_LABELS[id]} aria-current={tab === id ? 'page' : undefined} onClick={onClick}>
    <Icon name={TAB_ICONS[id]} size={18} /><span>{TAB_LABELS[id]}</span>
  </button>

export function DesktopNav({ tab, go }: { tab: Tab; go: Go }) {
  return (
    <nav className="desktop-nav" aria-label="주 메뉴">
      {NAV_GROUPS.map(g => <section key={g.id} className="nav-group" aria-label={g.label}>
        <h2 className="nav-group-title">{g.label}</h2>
        <div className="nav-grid" data-group={g.id}>
          {g.tabs.map(id => <Link key={id} id={id} tab={tab} onClick={() => go(id)} />)}
        </div>
      </section>)}
    </nav>
  )
}

type MenuId = 'input' | 'tools'
const ITEMS: { id: Tab | MenuId; label: string; icon: IconName }[] = [
  { id: '홈', label: '홈', icon: 'home' }, { id: '보스', label: '보스', icon: 'flag' }, { id: '성장 추천', label: '추천', icon: 'spark' },
  { id: 'input', label: '입력', icon: 'user' }, { id: 'tools', label: '도구', icon: 'gem' },
]

export function MobileNav({ tab, go }: { tab: Tab; go: Go }) {
  const [menu, setMenu] = useState<MenuId | null>(null)
  // PC 폭이 되면 열린 시트 닫기 (메뉴는 CSS로 숨어도 열린 dialog는 남아서)
  useEffect(() => {
    const mq = matchMedia(PC), off = () => { if (mq.matches) setMenu(null) }
    mq.addEventListener('change', off); return () => mq.removeEventListener('change', off)
  }, [])
  const cur = groupOf(tab).id
  const sheet = NAV_GROUPS.find(g => g.id === menu)
  return <>
    <nav className="mobile-nav" aria-label="주 메뉴">
      {ITEMS.map(x => {
        const opens = x.id === 'input' || x.id === 'tools'
        const on = opens ? cur === x.id : tab === x.id
        return <button key={x.id} type="button" className="mobile-nav-item" data-active={on || undefined} aria-current={on && !opens ? 'page' : undefined}
          aria-haspopup={opens ? 'dialog' : undefined} aria-expanded={opens ? menu === x.id : undefined}
          onClick={() => opens ? setMenu(x.id as MenuId) : go(x.id as Tab)}>
          <Icon name={x.icon} size={22} /><span>{x.label}</span>
        </button>
      })}
    </nav>
    <Sheet open={!!sheet} title={sheet?.label} onClose={() => setMenu(null)}>
      <div className="nav-grid nav-sheet">
        {sheet?.tabs.map(id => <Link key={id} id={id} tab={tab} onClick={() => { setMenu(null); go(id) }} />)}
      </div>
    </Sheet>
  </>
}
