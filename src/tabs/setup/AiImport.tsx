// 스크린샷 → 사용자의 AI(ChatGPT·Gemini·Claude 등) → JSON → 스탯 프리셋. 이미지는 이 앱으로 안 옴
import { useState } from 'react'
import { Button, readNum } from '../../app/ui'

export type AiField = { key: string; label: string; hint?: string }

const prompt = (fields: AiField[]) => `메이플 키우기 스탯창 스크린샷에서 값을 읽어서 JSON 객체 하나로만 답해줘.

규칙
- 키 이름은 아래 목록 그대로 써. 화면에서 안 보이는 값은 빼고, 추측해서 채우지 마.
- 값은 화면에 보이는 숫자 그대로 (%, 쉼표는 있어도 되고 없어도 돼).
- 게임 전투력은 "1151조 2810억"처럼 화면 글자 그대로 문자열로.
- 설명, 코드 블록, 마크다운 없이 JSON만 일반 텍스트로.

키 목록
${fields.map(f => `- ${f.label}${f.hint ? ` (${f.hint})` : ''}`).join('\n')}

예시
{"공격력": 123456, "크리티컬 확률 %": 85.5, "게임 전투력 (억 단위)": "1151조 2810억"}`

export { readNum } // 숫자 칸과 같은 규칙 (ui.tsx)

/** AI 답(코드 블록·앞뒤 말이 섞여도)에서 첫 JSON 객체 → 아는 키만 숫자로 */
export function readAi(text: string, fields: AiField[], money: string[] = []) {
  // 복사 과정에서 섞이는 것: 줄 끝 \(마크다운 줄바꿈), &#x20; 같은 HTML 엔티티, 둥근 따옴표
  const clean = text
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/\\(\r?\n)/g, '$1').replace(/[“”]/g, '"').replace(/\u00a0/g, ' ')
  const m = clean.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('JSON 객체를 못 찾았어요')
  const obj = JSON.parse(m[0]) as Record<string, unknown>
  const byLabel = new Map(fields.map(f => [f.label.replace(/\s/g, ''), f]))
  const vals: Record<string, number> = {}
  const unknown: string[] = [], bad: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    const f = byLabel.get(k.replace(/\s/g, '')) ?? fields.find(x => x.key === k)
    if (!f) { unknown.push(k); continue }
    const n = readNum(v, money.includes(f.key))
    if (n == null || n < 0) bad.push(`${k}: ${JSON.stringify(v)}`)
    else vals[f.key] = n
  }
  return { vals, unknown, bad }
}

export default function AiImport({ fields, current, money, onApply }: {
  fields: AiField[]; current: Record<string, number | undefined>; money?: string[]; onApply: (vals: Record<string, number>) => void
}) {
  const [text, setText] = useState('')
  const [copied, setCopied] = useState(false)
  let res: ReturnType<typeof readAi> | null = null, err = ''
  if (text.trim()) try { res = readAi(text, fields, money) } catch (e) { err = (e as Error).message }
  const rows = res ? fields.filter(f => res!.vals[f.key] != null) : []
  const copy = () => navigator.clipboard.writeText(prompt(fields)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })
  return (
    <div className="stack">
      <small className="hint">프롬프트 복사 → AI에 스탯창 스크린샷과 붙여넣기 → 답을 아래에 붙여넣고 적용</small>
      <div className="row"><Button variant="ghost" onClick={copy}>{copied ? '복사됨' : '프롬프트 복사'}</Button></div>
      <textarea className="input ai-text" rows={5} value={text} placeholder='AI 답 붙여넣기 ({"공격력": 123456, ...})' onChange={e => setText(e.target.value)} />
      {err && <small className="hint">읽기 실패: {err}</small>}
      {res && <>
        {rows.map(f => <div key={f.key} className="row" style={{ justifyContent: 'space-between' }}>
          <small>{f.label}</small><small>{current[f.key] ?? '—'} → <b>{res!.vals[f.key]}</b></small>
        </div>)}
        {res.unknown.length > 0 && <small className="hint">모르는 키라 건너뜀: {res.unknown.join(', ')}</small>}
        {res.bad.length > 0 && <small className="hint">숫자로 못 읽음: {res.bad.join(', ')}</small>}
        <div className="row">
          <Button disabled={!rows.length} onClick={() => { onApply(res!.vals); setText('') }}>{rows.length}개 값 지금 프리셋에 적용</Button>
        </div>
      </>}
    </div>
  )
}
