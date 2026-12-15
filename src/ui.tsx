// 디자인 시스템 컴포넌트. 스타일은 index.css 토큰/클래스 사용.
import { useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react'

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

export const GRADE_COLOR: Record<string, string> = {
  노말: 'var(--g-normal)', 레어: 'var(--g-rare)', 에픽: 'var(--g-epic)',
  유니크: 'var(--g-unique)', 레전드리: 'var(--g-legendary)', 미스틱: 'var(--g-mystic)',
}
// 낮은 등급 먼저 (안정 정렬)
export const byGrade = <T extends { grade: string }>(list: T[]) =>
  [...list].sort((a, b) => GRADE_ORDER.indexOf(a.grade) - GRADE_ORDER.indexOf(b.grade))
export const GRADE_ORDER = Object.keys(GRADE_COLOR)
export const gradeStyle = (grade: string) => ({ '--c': GRADE_COLOR[grade] }) as CSSProperties

export function Card({ title, sub, actions, children }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      {(title || actions) && (
        <div className="card-head">
          <div><h2>{title}</h2>{sub && <div className="card-sub">{sub}</div>}</div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger'; size?: 'sm' }
export function Button({ variant, size, className, ...rest }: BtnProps) {
  return <button className={cx('btn', variant, size, className)} {...rest} />
}

/** 파일 선택 버튼 */
export function FileButton({ children, onFile, size }: { children: ReactNode; onFile: (text: string) => void; size?: 'sm' }) {
  return (
    <label className={cx('btn', size)}>
      {children}
      <input type="file" accept=".json" onChange={async e => {
        const file = e.target.files?.[0]
        e.target.value = ''
        if (file) onFile(await file.text())
      }} />
    </label>
  )
}

export function Field({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

/** "1,234" "44.5%" "-3" "1151조 2810억"(money=true면 억 단위) 같은 표기를 숫자로. 전체가 숫자 표기가 아니면 null ("약 1억~2억" 등) */
export function readNum(v: unknown, money = false): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const s = v.replace(/[,\s%+]/g, '')
  if (/[조억만]/.test(s)) {
    const m = /^(-?)((?:\d+(?:\.\d+)?[조억만])+)(\d+(?:\.\d+)?)?$/.exec(s)
    if (!m) return null
    let t = +(m[3] ?? 0)
    for (const [, n, u] of m[2].matchAll(/(\d+(?:\.\d+)?)([조억만])/g)) t += +n * (u === '조' ? 1e12 : u === '억' ? 1e8 : 1e4)
    if (m[1]) t = -t
    return money ? t / 1e8 : t
  }
  const n = Number(s)
  return s && Number.isFinite(n) ? n : null
}

/**
 * 숫자 칸: 고치는 동안엔 친 글자 그대로 (지우거나 "1." "-" 중간 상태에서 0으로 안 바뀜), 읽히는 값이면 바로 반영.
 * "1,234" "23.5%" "1억 2500만" 붙여넣기 OK. 칸을 떠날 때 min·max 안으로.
 */
export function NumberInput({ value, onValue, min, max, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'min' | 'max'> & { value: number; onValue: (v: number) => void; min?: number; max?: number }) {
  const [draft, setDraft] = useState<string | null>(null)
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n))
  return <input className="input" type="text" inputMode="decimal" autoComplete="off" value={draft ?? String(value ?? 0)}
    onFocus={e => { setDraft(String(value ?? 0)); e.target.select() }}
    onChange={e => { setDraft(e.target.value); const n = readNum(e.target.value); if (n != null && n === clamp(n)) onValue(n) }}
    onBlur={() => { const n = readNum(draft); const c = clamp(n ?? 0); if (n == null || c !== n) onValue(c); setDraft(null) }}
    {...rest} />
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />
}

export function Select({ className, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cx('select', className)} {...rest} />
}

export function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />{children}</label>
}

export function Badge({ grade, children }: { grade: string; children?: ReactNode }) {
  return <span className="badge" style={gradeStyle(grade)}>{children ?? grade}</span>
}

/** 접히는 묶음 */
export function Fold({ id, title, open, children }: { id?: string; title: ReactNode; open?: boolean; children: ReactNode }) {
  return <details id={id} open={open}><summary className="fold">{title}</summary>{children}</details>
}

// 별 n개 중 value개 채움. 같은 별을 다시 누르면 한 칸 내림
export function Stars({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="stars" role="radiogroup" aria-label="각성">
      {Array.from({ length: max }, (_, i) => (
        <button key={i} type="button" role="radio" aria-checked={i < value} aria-label={`${i + 1}각`}
          onClick={() => onChange(value === i + 1 ? i : i + 1)}>
          <Icon name="star" size={26} fill={i < value} />
        </button>
      ))}
    </div>
  )
}

/** 1234567 → 123만 4567, 1.2억 단위 */
export function ko(n: number) {
  const v = Math.round(n)
  if (v >= 1e8) return `${(v / 1e8).toFixed(2).replace(/\.?0+$/, '')}억`
  if (v >= 1e4) return `${Math.floor(v / 1e4).toLocaleString()}만${v % 1e4 ? ' ' + (v % 1e4).toLocaleString() : ''}`
  return v.toLocaleString()
}
// 하단 시트 모달 (native dialog: Esc·뒤 배경 탭으로 닫힘)
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (open && !d?.open) d?.showModal()
    if (!open && d?.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      {open && <div className="sheet-body">
        {/* 공통 머리: 제목 + 닫기, 길게 내려도 위에 붙어 있음 */}
        <div className="sheet-head"><b>{title}</b><Button size="sm" variant="ghost" onClick={onClose}>닫기</Button></div>
        {children}
      </div>}
    </dialog>
  )
}

// 게임 이미지 경로 (maple/icons.json). 앱 전체에서 한 번만 받음. 없으면 이미지 없이 표시.
type Icons = Record<string, Record<string, string>>
let iconsReq: Promise<Icons | null> | null = null
export function useIcons() {
  const [icons, setIcons] = useState<Icons | null>(null)
  useEffect(() => { (iconsReq ??= fetch('maple/icons.json').then(r => r.json()).catch(() => null)).then(setIcons) }, [])
  return icons
}

/** 등급 테두리 썸네일. pixel = 작은 도트 아이콘(유물·주문서) */
export function Thumb({ src, grade, pixel, size = 40 }: { src?: string; grade?: string; pixel?: boolean; size?: number }) {
  const style = { ...(grade ? gradeStyle(grade) : {}), width: size, height: size }
  return src ? <img className={cx('thumb', pixel && 'pixel')} src={src} alt="" loading="lazy" style={style} />
    : <span className="thumb" style={style} />
}

/** 아이콘 줄 (스킬·유물·동료 세트). sub = 아이콘 아래 작은 글씨 */
export function ThumbRow({ items, size = 40 }: { items: { src?: string; grade?: string; pixel?: boolean; label: string; sub?: ReactNode }[]; size?: number }) {
  return <div className="thumb-row">{items.map((x, i) => (
    <figure key={i} title={x.label} style={{ width: size + 16 }}><Thumb src={x.src} grade={x.grade} pixel={x.pixel} size={size} /><figcaption>{x.label}{x.sub != null && <small>{x.sub}</small>}</figcaption></figure>
  ))}</div>
}

/** 큰 숫자 요약 칸 */
export function Stat({ label, value, hero }: { label: ReactNode; value: ReactNode; hero?: boolean }) {
  return <div className={cx('stat', hero && 'hero')}><span>{label}</span><b>{value}</b></div>
}

/** 가로 막대 순위 (효율 비교) */
export function Bars({ items, unit = '%' }: { items: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(...items.map(i => i.value), 1e-9)
  return (
    <div className="bars">
      {items.map(i => (
        <div key={i.label} className="bar">
          <span>{i.label}</span><b>{i.value.toFixed(2)}{unit}</b>
          <div className="track"><div className="fill" style={{ width: `${Math.max(0, i.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  )
}

// ponytail: 아이콘 몇 개뿐이라 라이브러리 대신 직접 그린 SVG. 많아지면 lucide-react로 교체.
const ICONS = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2 21a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a7 7 0 0 1 4 6.5" /></>,
  gem: <path d="M6 3h12l4 6-10 12L2 9ZM2 9h20M10 3 8 9l4 12 4-12-2-6" />,
  cube: <path d="M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10" />,
  scroll: <path d="M8 3h11a2 2 0 0 1 2 2v2h-4M8 3a2 2 0 0 0-2 2v12a2 2 0 0 1-2 2h11a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2M10 9h4M10 13h4" />,
  leaf: <path d="M12 2l1.8 3.8 3.7-1.2-.9 3.9 3.9 1.6-3.4 2.3 1.4 3-4-.6L12 19l-2.5-4.2-4 .6 1.4-3L3.4 10l3.9-1.6-.9-3.9 3.7 1.2ZM12 19v3" />,
  spark: <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2Z" />,
  bolt: <path d="M13 2 4 14h7l-1 8 9-12h-7Z" />,
  flag: <path d="M5 22V3h12l-2 4.5L17 12H5" />,
  home: <path d="M3 11 12 3l9 8M5 9.5V21h5v-6h4v6h5V9.5" />,
  star: <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9Z" />,
  lock: <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
}
export type IconName = keyof typeof ICONS

export function Icon({ name, size = 20, fill }: { name: IconName; size?: number; fill?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden>{ICONS[name]}</svg>
  )
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: readonly { id: T; icon: IconName }[]; value: T; onChange: (t: T) => void }) {
  return (
    <nav className="tabs" role="tablist">
      {tabs.map(t => (
        <button key={t.id} role="tab" className="tab" aria-selected={t.id === value} onClick={() => onChange(t.id)}>
          <Icon name={t.icon} size={22} />{t.id}
        </button>
      ))}
    </nav>
  )
}
