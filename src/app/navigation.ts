import type { IconName } from './ui'
// 메뉴 구조: 화면(Tab) 11개를 쓰는 목적별 세 묶음으로 (Codex 설계안). Tab 값은 저장된 마지막 탭·go() 호출과 같아야 해서 그대로, 보이는 이름만 TAB_LABELS
export const TABS = ['홈', '보스', '성장 추천', '캐릭터', '스킬', '장비', '주문서', '어빌리티', '동료', '유물', '레벨업'] as const
export type Tab = (typeof TABS)[number]
export type Go = (tab: Tab) => void

export const NAV_GROUPS = [
  { id: 'results', label: '결과 보기', tabs: ['홈', '보스', '성장 추천'] },
  { id: 'input', label: '세팅 입력', tabs: ['캐릭터', '스킬', '동료', '유물'] },
  { id: 'tools', label: '성장 도구', tabs: ['장비', '주문서', '어빌리티', '레벨업'] },
] as const satisfies readonly { id: string; label: string; tabs: readonly Tab[] }[]

export const TAB_LABELS: Record<Tab, string> = {
  홈: '홈', 보스: '보스 시뮬', '성장 추천': '성장 추천', 캐릭터: '캐릭터·스탯', 스킬: '스킬', 동료: '동료', 유물: '유물',
  장비: '장비·큐브', 주문서: '주문서', 어빌리티: '어빌리티', 레벨업: '레벨업',
}

export const groupOf = (t: Tab) => NAV_GROUPS.find(g => (g.tabs as readonly Tab[]).includes(t))!

/** PC 좁은 메뉴(아이콘 줄)·폰 시트에 쓰는 아이콘 */
export const TAB_ICONS: Record<Tab, IconName> = {
  홈: 'home', 보스: 'flag', '성장 추천': 'spark', 캐릭터: 'user', 스킬: 'bolt', 동료: 'users', 유물: 'star',
  장비: 'gem', 주문서: 'scroll', 어빌리티: 'cube', 레벨업: 'up',
}
