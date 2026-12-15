import { CALC, type CalcKind } from './calc'
self.onmessage = (e: MessageEvent<{ id: number; kind: CalcKind; args: never }>) => {
  const { id, kind, args } = e.data
  try { self.postMessage({ id, ok: CALC[kind](args) }) } catch (err) { self.postMessage({ id, err: String(err) }) }
}
