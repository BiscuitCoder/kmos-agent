import React, { useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { startDashboard } from './dashboard'
import '@fontsource/chakra-petch/latin-500.css'
import '@fontsource/chakra-petch/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/saira-semi-condensed/latin-300.css'
import '@fontsource/saira-semi-condensed/latin-400.css'
import '@fontsource/saira-semi-condensed/latin-500.css'
import { Jarvis } from './Jarvis'
import './style.css'

const icons = {
  overview: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19.07 4.93A10 10 0 0 0 6.99 3.34"/><path d="M4 6h.01"/><path d="M2.29 9.62A10 10 0 1 0 21.31 8.35"/><path d="M16.24 7.76A6 6 0 1 0 8.23 16.67"/><path d="M12 18h.01"/><path d="M17.99 11.66A6 6 0 0 1 15.77 16.67"/><circle cx="12" cy="12" r="2"/><path d="m13.41 10.59 5.66-5.66"/></svg>,
  agents: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  approvals: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>,
  tasks: <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M8 7v7"/><path d="M12 7v4"/><path d="M16 7v9"/></svg>,
  schedules: <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>,
  usage: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>,
}

function Navigation({ mobile, page, navigate }) {
  const Nav = mobile ? 'div' : 'nav'
  return (
    <Nav className={mobile ? 'mtabs' : 'nav'} aria-label="Sections">
      {Object.keys(icons).map(id => (
        <button key={id} type="button" data-page={id}
          className={(mobile ? 'mtb' : 'nv') + (page === id ? ' on' : '')}
          aria-current={page === id ? 'page' : undefined}
          onClick={() => navigate(id)}>
          {!mobile && icons[id]}
          {mobile ? id.toUpperCase() : <span>{id.toUpperCase()}</span>}
          {id === 'approvals' && (mobile
            ? <> <b data-pending data-bump /></>
            : <span className="nv-n" data-pending data-bump />)}
          {!mobile && <i />}
        </button>
      ))}
    </Nav>
  )
}

function Panel({ name, delay, height, left, top, width, stack }) {
  return <div className={width ? 'abs' : undefined} style={width ? {
      left: left / 14.4 + '%', top: top / 9 + '%', width: width / 14.4 + '%', height: height / 9 + '%'
    } : { height }}
    data-panel={name} data-delay={delay} data-layout={stack ? 'stack' : undefined} />
}

function Leaders() {
  return (
    <svg className="leaders" width="100%" height="100%" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
      <polyline className="ld" data-k="limits"   points="372,160 500,160 556,216"  pathLength="1" style={{ transitionDelay: '400ms,0s,0s' }}/>
      <rect className="ldq" data-k="limits"   x="553" y="213" width="6" height="6" style={{ transitionDelay: '1100ms,0s' }}/>
      <text className="ldt" data-k="limits"   x="384" y="152">LIMITS</text>
      <polyline className="ld" data-k="sched"    points="372,440 430,440 485,385"  pathLength="1" style={{ transitionDelay: '480ms,0s,0s' }}/>
      <rect className="ldq" data-k="sched"    x="482" y="382" width="6" height="6" style={{ transitionDelay: '1180ms,0s' }}/>
      <text className="ldt" data-k="sched"    x="384" y="432">SCHEDULE</text>
      <polyline className="ld" data-k="pulse"    points="372,630 535,630 554,611"  pathLength="1" style={{ transitionDelay: '560ms,0s,0s' }}/>
      <rect className="ldq" data-k="pulse"    x="551" y="608" width="6" height="6" style={{ transitionDelay: '1260ms,0s' }}/>
      <text className="ldt" data-k="pulse"    x="384" y="622">PULSE</text>
      <polyline className="ld" data-k="spend"    points="1068,160 940,160 884,216" pathLength="1" style={{ transitionDelay: '440ms,0s,0s' }}/>
      <rect className="ldq" data-k="spend"    x="881" y="213" width="6" height="6" style={{ transitionDelay: '1140ms,0s' }}/>
      <text className="ldt" data-k="spend"    x="1056" y="152" textAnchor="end">SPEND</text>
      <polyline className="ld" data-k="roster"   points="1068,440 1010,440 955,385" pathLength="1" style={{ transitionDelay: '520ms,0s,0s' }}/>
      <rect className="ldq" data-k="roster"   x="952" y="382" width="6" height="6" style={{ transitionDelay: '1220ms,0s' }}/>
      <text className="ldt" data-k="roster"   x="1056" y="432" textAnchor="end">ROSTER</text>
      <polyline className="ld" data-k="activity" points="1068,630 905,630 886,611" pathLength="1" style={{ transitionDelay: '600ms,0s,0s' }}/>
      <rect className="ldq" data-k="activity" x="883" y="608" width="6" height="6" style={{ transitionDelay: '1300ms,0s' }}/>
      <text className="ldt" data-k="activity" x="1056" y="622" textAnchor="end">ACTIVITY</text>
      <polyline className="ld" data-k="waiting"  points="720,648 720,620" pathLength="1" style={{ transitionDelay: '640ms,0s,0s' }}/>
      <rect className="ldq" data-k="waiting"  x="717" y="617" width="6" height="6" style={{ transitionDelay: '1340ms,0s' }}/>
    </svg>
  )
}

const mobile = matchMedia('(max-width:768px)')

function App() {
  const [compact, setCompact] = useState(mobile.matches)
  useLayoutEffect(() => {
    const resize = () => setCompact(mobile.matches)
    mobile.addEventListener('change', resize)
    return () => mobile.removeEventListener('change', resize)
  }, [])
  const [page, navigate] = useState('overview')
  const hour = new Date().getHours()
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"
  const history = useRef([])
  const dashboard = useRef(null)

  useLayoutEffect(() => {
    dashboard.current = startDashboard(navigate)
    return () => dashboard.current.dispose()
  }, [])

  useLayoutEffect(() => {
    dashboard.current.showPage(page)
  }, [page])

  return <>
    <div className="stage">
      <div className="d gridbg" id="desk">
        <div className="spot"></div>
        <header className="topbar">
          <div className="brand"><b>J.A.R.V.I.S.</b><span>7 agents online</span></div>
          <Navigation page={page} navigate={navigate} />
          <div className="tb-r">
            {document.fullscreenEnabled && <button className="fullscreen" title="Toggle fullscreen" onClick={() => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()}>
              <svg viewBox="0 0 24 24"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/></svg>
            </button>}
            <div className="pal"><div className="pal-c" data-pal></div></div>
            <div className="clk"><b className="tab" data-clock>00:00:00</b><span className="sub"><span data-date></span><span>LOCAL</span></span></div>
          </div>
        </header>

        <section className={page === 'overview' ? 'pg on' : 'pg'} data-page="overview">
          <Leaders />

          <Panel name="limits" delay={300} left={32} top={84} width={340} height={200} />
          <Panel name="sched" delay={380} left={32} top={300} width={340} height={284} />
          <Panel name="pulse" delay={460} left={32} top={600} width={340} height={272} />
          <Panel name="spend" delay={340} left={1068} top={84} width={340} height={232} />
          <Panel name="roster" delay={420} left={1068} top={332} width={340} height={252} />
          <Panel name="activity" delay={500} left={1068} top={600} width={340} height={272} />

          <div className="greet">
            <b>{greeting}, <em>sir.</em></b>
            <span data-greet></span>
          </div>
          {page === 'overview' && !compact && <Jarvis history={history}/>}
        </section>

        <section className={page === 'agents' ? 'pg on' : 'pg'} data-page="agents">
          <Panel name="agentlist" delay={0} left={32} top={84} width={340} height={788} />
          <Panel name="agentdetail" delay={80} left={392} top={84} width={656} height={380} />
          <Panel name="transcript" delay={160} left={392} top={480} width={656} height={392} />
          <Panel name="org" delay={120} left={1068} top={84} width={340} height={420} />
          <Panel name="handoffs" delay={200} left={1068} top={520} width={340} height={352} />
        </section>

        <section className={page === 'approvals' ? 'pg on' : 'pg'} data-page="approvals">
          <Panel name="queue" delay={0} left={32} top={84} width={860} height={520} />
          <Panel name="apdetail" delay={80} left={912} top={84} width={496} height={520} />
          <Panel name="apstats" delay={160} left={32} top={620} width={668} height={252} />
          <Panel name="rules" delay={220} left={720} top={620} width={688} height={252} />
        </section>

        <section className={page === 'tasks' ? 'pg on' : 'pg'} data-page="tasks">
          <Panel name="cmd" delay={0} left={32} top={84} width={1376} height={124} />
          <Panel name="board" delay={100} left={32} top={224} width={1376} height={648} />
        </section>

        <section className={page === 'schedules' ? 'pg on' : 'pg'} data-page="schedules">
          <Panel name="jobs" delay={0} left={32} top={84} width={440} height={788} />
          <Panel name="timeline" delay={80} left={492} top={84} width={916} height={400} />
          <Panel name="overnight" delay={160} left={492} top={500} width={916} height={372} />
        </section>

        <section className={page === 'usage' ? 'pg on' : 'pg'} data-page="usage">
          <Panel name="spendsum" delay={0} left={32} top={84} width={1376} height={136} />
          <Panel name="chart" delay={80} left={32} top={236} width={900} height={364} />
          <Panel name="limitsfull" delay={140} left={952} top={236} width={456} height={364} />
          <Panel name="agentcost" delay={200} left={32} top={616} width={900} height={256} />
          <Panel name="budget" delay={260} left={952} top={616} width={456} height={256} />
        </section>

        <div className="fc-l" style={{ left: '12px', bottom: '12px', borderWidth: '0 0 1px 1px' }}></div>
        <div className="fc-l" style={{ right: '12px', bottom: '12px', borderWidth: '0 1px 1px 0' }}></div>
        <div className="foot" style={{ left: '44px' }}><span data-pgname>{page.toUpperCase()}</span><span>UPTIME 41 D</span></div>
        <div className="foot" style={{ right: '44px' }}><span>14 SESSIONS</span><span>LOCAL NODE</span></div>
      </div>
    </div>

    <div className="m gridbg" id="mob">
      <div className="spot"></div>
      <div className="fc-l" style={{ left: '8px', top: '8px', width: '18px', height: '18px', borderWidth: '1px 0 0 1px' }}></div>
      <div className="fc-l" style={{ right: '8px', top: '8px', width: '18px', height: '18px', borderWidth: '1px 1px 0 0' }}></div>
      <div className="m-in">
        <div className="mhd">
          <div className="brand"><b>J.A.R.V.I.S.</b><span>7 agents online</span></div>
          <div className="clk"><b className="tab" data-clock>00:00:00</b><span className="sub" style={{ color: 'var(--signal)' }}>SYSTEM ONLINE</span></div>
        </div>
        <Navigation mobile page={page} navigate={navigate} />

        <div className={page === 'overview' ? 'mpg on' : 'mpg'} data-page="overview">
          <div className="mgreet">
            <b>{greeting}, <em>sir.</em></b>
            <span data-greet></span>
          </div>
          <div className="mpal" data-pal></div>
          {page === 'overview' && compact && <Jarvis history={history}/>}
          <Panel name="limits" delay={360} height={200} />
          <Panel name="sched" delay={420} height={284} />
          <Panel name="roster" delay={480} height={252} />
          <Panel name="spend" delay={540} height={232} />
          <Panel name="activity" delay={600} height={300} />
          <Panel name="pulse" delay={660} height={272} />
        </div>
        <div className={page === 'agents' ? 'mpg on' : 'mpg'} data-page="agents">
          <Panel name="agentlist" delay={0} height={720} />
          <Panel name="agentdetail" delay={80} height={440} stack />
          <Panel name="transcript" delay={160} height={340} />
          <Panel name="org" delay={220} height={380} />
          <Panel name="handoffs" delay={280} height={352} />
        </div>
        <div className={page === 'approvals' ? 'mpg on' : 'mpg'} data-page="approvals">
          <Panel name="queue" delay={0} height={540} stack />
          <Panel name="apdetail" delay={80} height={560} />
          <Panel name="apstats" delay={160} height={280} stack />
          <Panel name="rules" delay={220} height={270} />
        </div>
        <div className={page === 'tasks' ? 'mpg on' : 'mpg'} data-page="tasks">
          <Panel name="cmd" delay={0} height={200} stack />
          <Panel name="board" delay={100} height={1500} stack />
        </div>
        <div className={page === 'schedules' ? 'mpg on' : 'mpg'} data-page="schedules">
          <Panel name="jobs" delay={0} height={720} />
          <Panel name="timeline" delay={80} height={400} stack />
          <Panel name="overnight" delay={160} height={440} stack />
        </div>
        <div className={page === 'usage' ? 'mpg on' : 'mpg'} data-page="usage">
          <Panel name="spendsum" delay={0} height={210} stack />
          <Panel name="chart" delay={80} height={320} />
          <Panel name="limitsfull" delay={140} height={380} />
          <Panel name="agentcost" delay={200} height={300} stack />
          <Panel name="budget" delay={260} height={256} />
        </div>
        <div className="mfoot"><span data-pgname>{page.toUpperCase()}</span><span>UPTIME 41 D</span></div>
      </div>
    </div>
  </>
}

createRoot(document.getElementById('root')).render(<App />)
