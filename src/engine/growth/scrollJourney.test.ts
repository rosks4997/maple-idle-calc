import { describe, expect, it } from 'vitest'
import { calculateScrollPlan, successChance, treasureBoost, treasureProgress } from './scrollJourney'
import type { Scroll, ScrollData, JourneyData } from './scrollJourney'

const normal: Scroll = { id: 1054, name: '115레벨 주문서', grade: 'Grade1', kind: 'trace',
  viewLevel: 115, requireLevel: 115, icon: '', baseP: .15, onlySlots: [],
  costs: { MAGIC_SCROLL: 1800, Gold: 100000 },
  effects: { Attack: [{ raw: 2500, p: 1 }], AttackPower2: [{ raw: 12, p: 1 }] } }
const reset: Scroll = { ...normal, id: 1, kind: 'reset', baseP: null, costs: { MAGIC_SCROLL: 50 }, effects: {} }
const last: Scroll = { ...normal, id: 10002, kind: 'slot', onlySlots: [10], baseP: 1,
  effects: { MainStat: [{raw: 900,p: .7}, {raw: 1000,p: .3}] } }
const data: ScrollData = { scrolls: [normal, reset, last], rules: {
  slotBonus: [0,0,0,0,.1,0,0,0,0,.2], guildBonus: [0,.01,.02,.03], membershipBonus: .02,
  guildLevelRequired: 7, save: { FreeDia: 500 }, load: { FreeDia: 500 },
} }
const plan = { ids: Array<number>(10).fill(1054), target: 5 }
const treasure: JourneyData = { reqExpByLevel:[null,3456000,4248000], boosts:[
  {gain:.2,p:.6},{gain:.25,p:.3},{gain:.3,p:.1}], stackLevels:2, weeklyAds:1,
  weeklyPremiumExtra:1, expRateByChapter:{'20':1e-7}, cards:[] }

describe('scroll plan', () => {
  it('adds bonuses in percentage points and enforces slot restrictions', () => {
    expect(successChance(data, normal, 5, 3, true)).toBe(.30)
    expect(successChance(data, normal, 10, 3, true)).toBe(.40)
    expect(successChance(data, last, 10, 3, true)).toBe(1)
    expect(() => successChance(data, last, 1)).toThrow()
    expect(() => successChance(data, reset, 1)).toThrow()
    expect(() => calculateScrollPlan(data, {...plan,characterLevel:114})).toThrow()
  })
  it('accounts for all 1024 success paths, including early resets and conditional stats', () => {
    const result = calculateScrollPlan(data, {...plan,stopWhenImpossible:true})
    let win = 0, calls = 0, weighted = 0
    for (let bits=0; bits<1024; bits++) {
      let prob = 1, count = 0, attempted = 0
      for (let i=0; i<10; i++) {
        if (count+10-i >= 5) attempted++
        const ok = (bits >> i) & 1
        const p = i===4 ? .25 : i===9 ? .35 : .15
        prob *= ok ? p : 1-p
        count += ok
      }
      calls += prob * attempted
      if (count >= 5) {
        win += prob
        weighted += prob * count
      }
    }
    expect(result.distribution.reduce((x,y)=>x+y)).toBeCloseTo(1,12)
    expect(result.goalP).toBeCloseTo(win,12)
    expect(result.expectedSuccesses).toBeCloseTo(1.8,12)
    expect(result.expectedStats.AttackPower2).toBeCloseTo(2.16,12)
    expect(result.targetStats?.Attack).toBeCloseTo(2500*weighted/win,6)
    expect(result.fullCosts.MAGIC_SCROLL).toBe(18000)
    expect(result.untilGoal?.MAGIC_SCROLL).toBeCloseTo((calls*1800+50*(1-win))/win,5)
  })
  it('uses conditional outcome values and does not charge a reset after winning', () => {
    const result = calculateScrollPlan(data,{ids:[...plan.ids.slice(0,9),10002],target:1})
    expect(result.goalP).toBeCloseTo(1)
    expect(result.expectedStats.MainStat).toBeCloseTo(930)
    expect(result.untilGoal?.MAGIC_SCROLL).toBeCloseTo(18000)
  })
})

describe('journey treasure', () => {
  it('uses the next row for the overflow, and handles the last available row', () => {
    expect(treasureProgress(treasure,1,150)).toMatchObject({available:1,second:2124000,toNext:2124000})
    expect(treasureProgress(treasure,1,200)).toMatchObject({available:2,toNext:0})
    expect(treasureProgress(treasure,2,130).second).toBeNull()
    expect(() => treasureProgress(treasure,0,10)).toThrow()
  })
  it('weighs acceleration and rescales the remainder across levels', () => {
    const result = treasureBoost(treasure,1,90)
    expect(result.expectedPct).toBeCloseTo(22.5)
    expect(result.outcomes?.[0].percent).toBeCloseTo(100+10*3456000/4248000)
    expect(treasureBoost(treasure,1,200).outcomes).toBeNull()
  })
})
