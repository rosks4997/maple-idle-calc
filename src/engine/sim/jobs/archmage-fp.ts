// 아크메이지(불,독) 시뮬 동작 (검증 전). 지금은 공통 자료 해석(../jobSim.ts) 그대로.
// 인게임 대조로 공통 해석과 다른 동작이 확인되면 여기서 바꿈: const h = jobHooks(c); 필요한 것(cast·can·cool 등)만 감싸서 return h.
// 여러 직업에 같은 원인이면 여기서 땜질하지 말고 jobSim.ts에서 (AGENTS.md). 맞춘 뒤 ../jobData.ts VERIFIED에 추가
import { jobHooks } from '../jobSim'
import type { Ctx } from '../sim'

export default (c: Ctx) => jobHooks(c)
