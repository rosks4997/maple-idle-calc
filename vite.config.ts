import react from '@vitejs/plugin-react'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

/**
 * 공유판(--mode share): 미출시 콘텐츠(src/data/unreleased.json, Codex 정리)를 빌드 결과에서 데이터째 뺌.
 * 화면에서만 숨기면 JSON으로 보이니까. unreleased.json 자체는 앱이 안 읽어서 결과물에 안 들어감.
 */
function stripUnreleased(): Plugin {
  const gone = new Set<string>(JSON.parse(readFileSync('src/data/unreleased.json', 'utf8')).gear)
  type Item = { id: number; code: string; grade: string; tier: number; main: number[]; fixedSub: number[]; randomSub: number[] }
  let outDir = 'dist-share'
  const goneCodes = new Set<string>()
  return {
    name: 'strip-unreleased',
    enforce: 'pre',
    configResolved(c) { outDir = c.build.outDir },
    transform(code, id) {
      if (!id.endsWith('gear-options.json')) return
      const g = JSON.parse(code)
      const out = (g.items as Item[]).filter(i => gone.has(String(i.id)))
      const kept = (g.items as Item[]).filter(i => !gone.has(String(i.id)))
      out.forEach(i => goneCodes.add(i.code))
      const opts = (i: Item) => [...i.main, ...i.fixedSub, ...i.randomSub].map(String)
      const used = new Set(kept.flatMap(opts))
      for (const o of out.flatMap(opts)) if (!used.has(o)) delete g.options[o]
      g.items = kept
      // 변환 비용: 남은 장비에 없는 등급·티어
      for (const [grade, tiers] of Object.entries(g.changeCosts as Record<string, Record<string, unknown>>))
        for (const t of Object.keys(tiers)) if (!kept.some(i => i.grade === grade && String(i.tier) === t)) delete tiers[t]
      return { code: JSON.stringify(g), map: null }
    },
    closeBundle() {
      const edit = (f: string, fn: (j: Record<string, unknown>) => void) => {
        const p = `${outDir}/maple/${f}`
        if (!existsSync(p)) return // 게임 이미지·자료(public/maple)가 없는 클론 (공개 저장소)
        const j = JSON.parse(readFileSync(p, 'utf8')); fn(j); writeFileSync(p, JSON.stringify(j))
      }
      edit('equipment.json', j => { j.gear = (j.gear as { id: number }[]).filter(x => !gone.has(String(x.id))) })
      edit('icons.json', j => {
        const gear = j.gear as Record<string, string>, codes = j.gearCodes as Record<string, string>
        for (const id of gone) delete gear[id]
        for (const c of goneCodes) delete codes[c]
      })
    },
  }
}

/** 배포 자동 새로고침: 빌드마다 version.txt에 빌드 번호를 쓰고, 앱은 같은 번호를 들고 있다가 다르면 새로고침 (src/app/main.tsx) */
const BUILD = String(Date.now())
const version: Plugin = { name: 'version', apply: 'build', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.txt', source: BUILD }) } }

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), version, mode === 'share' && stripUnreleased()],
  define: { 'import.meta.env.VITE_BUILD': JSON.stringify(BUILD) },
}))
