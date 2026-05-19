import { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import SetupScreen from './screens/SetupScreen'
import JudgeScreen from './screens/JudgeScreen'
import MainScreen from './screens/MainScreen'
import LeaderboardScreen from './screens/LeaderboardScreen'
import AdminScreen from './screens/AdminScreen'

const params = new URLSearchParams(window.location.search)
const mode = params.get('mode')
const sessionId = params.get('session')
const athleteName = params.get('athlete')

function App() {
  useEffect(() => {
    const setVh = () =>
      document.documentElement.style.setProperty('--vh', `${window.innerHeight * 0.01}px`)
    setVh()
    window.addEventListener('resize', setVh)
    return () => window.removeEventListener('resize', setVh)
  }, [])

  if (mode === 'judge' && sessionId)
    return (
      <JudgeScreen
        sessionId={sessionId}
        initAthlete={athleteName ? decodeURIComponent(athleteName) : null}
      />
    )

  if (mode === 'screen' && sessionId)
    return <MainScreen sessionId={sessionId} />

  if (mode === 'leaderboard')
    return <LeaderboardScreen />

  if (mode === 'admin')
    return <AdminScreen />

  return <SetupScreen />
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />)
