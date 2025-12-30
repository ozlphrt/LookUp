import './App.css'
import FlightMap from './components/FlightMap'

function App() {
  return (
    <div className="app">
      <header className="app-header">
        <h1>Flight Radar - Seattle Tacoma</h1>
      </header>
      <main className="app-main">
        <FlightMap />
      </main>
    </div>
  )
}

export default App

