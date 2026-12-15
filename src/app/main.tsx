import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './index.css'
import App from './App.tsx'
import { hasSaved, parse, save } from '../state/store'

// 예전 주소(Netlify)에서 넘어올 때 그 기기의 데이터를 주소 # 뒤에 담아 옴 (netlify-redirect/index.html).
// # 뒤는 서버로 안 가고 이 브라우저 안에서만 읽음. 이 주소에 데이터가 이미 있으면 바꿀지 물어봄
const IMPORT = '#import='
if (location.hash.startsWith(IMPORT)) {
  try {
    const bin = atob(location.hash.slice(IMPORT.length).replace(/-/g, '+').replace(/_/g, '/'))
    const data = parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))))
    if (!hasSaved() || confirm('예전 주소에서 쓰던 데이터를 가져왔어요. 지금 이 주소의 데이터를 그걸로 바꿀까요?')) save(data)
  } catch { /* 깨진 링크: 무시 */ }
  history.replaceState(null, '', location.pathname + location.search)
}

// 새로 배포되면 자동 새로고침: 탭으로 돌아올 때·1분마다 version.txt 확인. 입력 중이면 미룸 (편집은 바뀔 때마다 저장돼서 새로고침해도 안 잃음)
if (import.meta.env.PROD) {
  const check = async () => {
    if (document.visibilityState !== 'visible') return
    const v = await fetch(`version.txt?t=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : null).catch(() => null)
    const typing = document.activeElement?.matches('input, textarea, select')
    if (v && /^\d+$/.test(v.trim()) && v.trim() !== import.meta.env.VITE_BUILD && !typing) location.reload()
  }
  document.addEventListener('visibilitychange', check)
  setInterval(check, 60000)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
