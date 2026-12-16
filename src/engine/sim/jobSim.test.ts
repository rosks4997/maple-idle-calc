import { expect, test } from 'vitest'
import { DEFAULT_STATS } from './damage'
import { JOBS } from './jobData'
import { evalCond, evalExpr } from './jobSim'
import { simulate } from './sim'

test('조건식', () => {
  const look = (n: string, a: string[]) => n === 'CreatureStateCount' ? (a[1] === 'X' ? 10 : 0) : n === 'Trigger.StateName' ? 'HolyCharge' : 1
  expect(evalCond('$CreatureStateCount(FiredCreature;X) == 10', look)).toBe(true)
  expect(evalCond('$CreatureStateCount(FiredCreature;Y) > 0 || $Trigger.StateName == \'HolyCharge\'', look)).toBe(true)
  expect(evalCond('$CreatureStateCount(FiredCreature;X) + $CreatureStateCount(FiredCreature;Y) == 0', look)).toBe(false)
})

test('계수 매크로 (Codex simRules 예시, Lv1 raw)', () => {
  const st = (c: Record<string, number>, max = 4) => (n: string, a: string[]) => n.endsWith('MaxCount') ? max : n === 'ProjectileFireCount' ? c.fire ?? 0 : c[a[a.length - 1]] ?? 0
  const m = { ...JOBS['wind-breaker'].macros, ...JOBS.hero.macros, ...JOBS['night-walker'].macros }
  expect(evalExpr('#TriflingWhim(360;200)', st({}), m)).toBeCloseTo(360)
  expect(evalExpr('#TriflingWhim(360;200)', st({ TriflingWhim_Damaged: 4 }), m)).toBeCloseTo(72)
  expect(evalExpr('#FlashSlash(3500)', st({ ComboAttack: 2 }), m)).toBe(3500)
  expect(evalExpr('#FlashSlash(3500)', st({ ComboAttack: 3 }), m)).toBe(5250)
  expect(evalExpr('#EnhanceRagingBlow_Mastery(200)', st({ ComboAttack: 8 }), m)).toBe(600)
  expect(evalExpr('#ShadowBat(900;250)', st({ fire: 3 }), m)).toBe(225)
  expect(evalExpr('(1000 - $X(a))', st({ a: 300 }), m)).toBe(700)
})

test('비숍·팔라딘 자료 해석 시뮬: 연계·발동·투사체가 피해에 들어감', () => {
  const run = (job: string, slots: number[]) => simulate({ job, stats: { ...DEFAULT_STATS, attack: 1e6, attackSpeed: 50 }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(JOBS[job].masteries.map(m => m.id)), slots, ccImmune: true })
  const b = run('bishop', [64010, 64020, 64030, 64060, 64050, 64040])
  const has = (r: typeof b, name: string) => r.bySkill.some(x => x.name === name && x.dmg > 0)
  expect(b.unsupported).toBeUndefined()
  for (const n of ['빅뱅', '앤젤레이', '제네시스 타격', '바하뮤트 타격', '페더 추가 공격']) expect(has(b, n)).toBe(true)
  expect(b.uptime['인피니티']).toBeGreaterThan(0)
  const p = run('paladin', [24010, 24020, 24030, 23040, 22020, 23050])
  for (const n of ['블래스트', '디바인 저지먼트 타격', '노블 디맨드 타격', '파이널 어택']) expect(has(p, n)).toBe(true)
  expect(p.uptime['어드밴스드 홀리 차지']).toBeGreaterThan(0.3)
})

test('16직업: 빈 스킬 칸이어도 기본 공격으로 피해가 남', () => {
  for (const job of Object.keys(JOBS)) {
    const r = simulate({ job, stats: { ...DEFAULT_STATS, attack: 1e6 }, target: { defense: 0, evasion: 0, isBoss: true },
      charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(), slots: [], ccImmune: true })
    expect(r.total, job).toBeGreaterThan(0)
  }
})

test('직업 바꾸기: 스킬 칸을 직업별로 치워 두고 되돌아오면 그대로', async () => {
  const { emptyStore, switchJob } = await import('../../state/store')
  const { ownerOf } = await import('./jobData')
  const d = emptyStore()
  const p = d.presets.skill[0] as { id: string; data: { slots: ({ id: number; auto: boolean } | null)[] } }
  p.data.slots = [{ id: 114010, auto: true }, { id: 9000, auto: true }]
  switchJob(d, 'paladin', ownerOf, 'viper')
  expect(p.data.slots).toEqual([])
  p.data.slots = [{ id: 24010, auto: true }]
  switchJob(d, 'viper', ownerOf, 'paladin')
  expect(p.data.slots.map(x => x?.id)).toEqual([114010, 9000])
  switchJob(d, 'paladin', ownerOf, 'viper')
  expect(p.data.slots.map(x => x?.id)).toEqual([24010])
  // 예전 버전처럼 직업만 바뀌고 바이퍼 칸이 남은 경우: 바이퍼로 가면 바이퍼 칸 복구
  const e = emptyStore(), q = e.presets.skill[0] as typeof p
  e.profile.job = 'bishop'; q.data.slots = [{ id: 114010, auto: true }]
  switchJob(e, 'viper', ownerOf, 'bishop')
  expect(q.data.slots.map(x => x?.id)).toEqual([114010])
  // 스탯: 처음 가는 직업은 복사, 돌아오면 그 직업 스탯
  const f = emptyStore(), st = f.presets.stats[0] as { data: { attack: number } }
  st.data.attack = 100
  switchJob(f, 'bishop', ownerOf, 'viper')
  expect(st.data.attack).toBe(100)
  st.data.attack = 200
  switchJob(f, 'viper', ownerOf, 'bishop')
  expect(st.data.attack).toBe(100)
  switchJob(f, 'bishop', ownerOf, 'viper')
  expect(st.data.attack).toBe(200)
})

test('안 배운 마스터리 효과·켜지 않은 발동 효과는 안 터짐 (Codex B40·B41)', () => {
  const run = (job: string, masteries: number[], slots: number[] = []) => simulate({ job, stats: { ...DEFAULT_STATS, attack: 1e6 }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(masteries), slots: slots.slice(0, 6), ccImmune: true, rng: () => 0 })
  const dmgOf = (r: ReturnType<typeof run>, re: RegExp) => r.bySkill.filter(x => re.test(x.name)).reduce((s, x) => s + x.dmg, 0)
  expect(dmgOf(run('night-walker', []), /^엘리멘트 : 다크니스 연계/)).toBe(0)
  // 보우마스터 70275(130 마스터리, 퀴버 카트리지 적중 시 발동): 확률 항상 성공으로 돌려도 안 배우면 0
  const off = run('bowmaster', [], JOBS.bowmaster.actives), on = run('bowmaster', [70275], JOBS.bowmaster.actives)
  expect(on.total).toBeGreaterThan(off.total)
})

test('샤프 아이즈 = 그 순간 크뎀 × 20% (크뎀이 클수록 이득이 큼), 중첩 감시 효과는 겹쳐 더하지 않음', async () => {
  const { addState } = await import('./jobData')
  const l: { s: number; e: number; v: number; state: string }[] = []
  addState(l, { s: 0, e: 2000, v: 40, state: 'x' }); addState(l, { s: 500, e: 2500, v: 80, state: 'x' })
  expect(l).toEqual([{ s: 0, e: 500, v: 40, state: 'x' }, { s: 500, e: 2500, v: 80, state: 'x' }])
  const k: { s: number; e: number; v: number; state: string }[] = [] // 여러 중첩: 새 중첩이 붙으면 전부 지속 다시 시작
  addState(k, { s: 0, e: 2000, v: 1, state: 'y' }, 5); addState(k, { s: 1500, e: 3500, v: 1, state: 'y' }, 5)
  expect(k.map(x => x.e)).toEqual([3500, 3500])
  const run = (cd: number, slots: number[]) => simulate({ job: 'bowmaster', stats: { ...DEFAULT_STATS, attack: 1e6, critChance: 100, critDamage: cd }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(), slots, ccImmune: true }).total
  const gain = (cd: number) => run(cd, [74030]) / run(cd, []) - 1
  expect(gain(400)).toBeGreaterThan(gain(100))
})

test('쿨감: 비율 뒤 고정, 7초 아래는 고정 1초당 0.5초, 하한 4초', async () => {
  const { cutCool } = await import('./jobData')
  expect(cutCool(20000, 2)).toBe(18000)
  expect(cutCool(8000, 2)).toBe(6500) // 1초는 그대로, 남은 1초는 0.5초
  expect(cutCool(5000, 4)).toBe(4000)
  expect(cutCool(3000, 2)).toBe(3000)
  expect(cutCool(20000, 0, 10)).toBe(18000)
  expect(cutCool(0, 2)).toBe(0)
})

test('예약 지연: DelayMs + trunc(거리 1000mm × DistanceDelayMs / 1000) (보우마스터 애로우 블로우 500ms 틱, L100 → 600ms)', () => {
  const r = simulate({ job: 'bowmaster', stats: { ...DEFAULT_STATS, attack: 1e6 }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(), slots: [], ccImmune: true })
  const ts = r.hitLog.map(h => h[0])
  expect(ts).toContain(600)
  expect(ts).not.toContain(500)
})

test('발동 주기 식 #FastByAttackSpeed: 보우마스터 퀴버 카트리지가 공속만큼 자주 발동', () => {
  const run = (attackSpeed: number) => simulate({ job: 'bowmaster', stats: { ...DEFAULT_STATS, attack: 1e6, attackSpeed }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 140, baseLevels: [60, 90, 120, 120], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(), slots: [], ccImmune: true }).bySkill.find(x => x.name === '퀴버 카트리지')?.dmg ?? 0
  const [a, b] = [run(0), run(100)]
  expect(a).toBeGreaterThan(0)
  expect(b / a).toBeGreaterThan(1.9) // 1000ms → 500ms (끝 경계로 2배 근처)
})

test('나이트워커: 연계 투사체 피해도 ReplaceBaseAttack이면 기공, 반사 투사체 첫 타는 발사 수 0 (배트 커뮤니온 II, docs/combat-share-and-lifetime.md)', async () => {
  const { jobData } = await import('./jobData')
  const r = simulate({ job: 'night-walker', stats: { ...DEFAULT_STATS, attack: 1e6 }, target: { defense: 0, evasion: 0, isBoss: true }, charLevel: 125,
    baseLevels: [60, 90, 120, 75], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(jobData('night-walker').masteries.filter(m => m.req <= 125).map(m => m.id)),
    slots: [134010, 9001, 131030, 132020, 133020, 133030, 134020, 134040, 134030], ccImmune: true, rng: () => 0 })
  expect(r.groups.some(g => g.sid === 134011 && g.base)).toBe(true) // 퀸터플 스로우 연계
  expect(r.bySkill.find(b => b.name === '배트 커뮤니온 II 연계')?.dmg ?? 0).toBeGreaterThan(0)
})

test('마스터리 보뎀 추가는 그 작업이 보스용일 때만 · 플레임위자드 보스전 시작 여우 정령 → 인페르노라이즈 (docs/job-damage-share-four.md)', () => {
  const run = (job: string, slots: number[]) => simulate({ job, stats: { ...DEFAULT_STATS, attack: 1e6, attackSpeed: 90 }, target: { defense: 0, evasion: 0, isBoss: true },
    charLevel: 125, baseLevels: [60, 90, 120, 75], bonus: [0, 0, 0, 0], allBonus: 0, masteries: new Set(JOBS[job].masteries.filter(m => m.req <= 125).map(m => m.id)), slots, ccImmune: true })
  // 프리져 83021 = 일반 몬스터 데미지 작업 → 80195의 +100%가 보스에 들어가면 안 됨
  const m = run('marksman', [83020, 84010, 84020, 84040, 84030])
  const fr = m.groups.filter(g => g.sid === 83021)
  expect(fr.length).toBeGreaterThan(0)
  for (const g of fr) expect(g.boss).toBe(0)
  // 여우 정령이 켜져야 인페르노라이즈(154072)가 나가고, 보스면 OnTryAttack 154071 → 154074 추가타
  const f = run('flame-wizard', [153020, 153030, 154010, 154020, 154070, 154040])
  expect(f.groups.some(g => g.sid === 154072 && g.w > 0)).toBe(true)
  expect(f.groups.some(g => g.sid === 154074 && g.w > 0)).toBe(true)
})
