import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { jsPDF } from 'jspdf'
import { motion } from 'framer-motion'
import {
  ArrowUpRight,
  BarChart3,
  Bot,
  Briefcase,
  CalendarClock,
  Check,
  Command,
  FileUp,
  LayoutDashboard,
  ListTodo,
  LogOut,
  MessageSquareText,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import './index.css'
import { readSupabaseState, saveSupabaseState } from './supabasePortal'

const ENDPOINT = import.meta.env.VITE_WEBSTRA_SHEETS_ENDPOINT ?? ''
const STORAGE_KEY = 'webstra-focused-erp'
const SESSION_KEY = 'webstra-erp-session'
const UPI_ID = 'gatikgoyal23-1@oksbi'
const GA_MEASUREMENT_ID = 'G-VKS2FSDLN3'
const AI_ENDPOINT = import.meta.env.VITE_AI_ENDPOINT ?? ''
const ANALYTICS_ENDPOINT = import.meta.env.VITE_ANALYTICS_ENDPOINT ?? ''

type Role = 'Admin' | 'Client'
type LeadStage = 'New' | 'Contacted' | 'Meeting Booked' | 'Requirements' | 'Proposal' | 'Won' | 'Lost'
type RequestKind = 'Logo' | 'Reference Website' | 'Content' | 'Images' | 'Other'

type Client = {
  id: string
  name: string
  username: string
  password?: string
  phone: string
  website: string
  project: string
  status: string
  portalNote: string
  amount: number
  advancePaid: boolean
  advanceReference: string
  progress: string
}

type Meeting = {
  id: string
  clientName: string
  phone: string
  meetLink: string
  website: string
  notes: string
  date: string
  time?: string
}

type Lead = {
  id: string
  name: string
  phone: string
  website: string
  stage: LeadStage
  requirements: string
  clientId: string
}

type AssetRequest = {
  id: string
  clientId: string
  kind: RequestKind
  title: string
  instructions: string
  status: 'Requested' | 'Submitted' | 'Approved'
  responseText: string
  fileName: string
  fileDataUrl?: string
  adminFileName?: string
  adminFileDataUrl?: string
}

type TodoItem = {
  id: string
  title: string
  cadence: 'Daily' | 'Weekly'
  assignee?: string
  createdAt: string
  completedAt?: string
}

type ClientTask = {
  id: string
  title: string
  completedAt?: string
}

type ClientNote = {
  id: string
  clientName: string
  tasks: ClientTask[]
  notes: string
  createdAt: string
  updatedAt: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
}

type Session = {
  role: Role
  username: string
  clientId?: string
  passwordSnapshot?: string
}

type AppData = {
  clients: Client[]
  meetings: Meeting[]
  leads: Lead[]
  assetRequests: AssetRequest[]
  todos: TodoItem[]
  clientNotes: ClientNote[]
  teamMembers: string[]
}

type AnalyticsResponse = {
  ok: boolean
  setupRequired?: boolean
  error?: string
  missing?: string[]
  range?: string
  summary?: { users: number; sessions: number; conversions: number }
  sources?: Array<{ source: string; sessions: number; users: number }>
  pages?: Array<{ page: string; views: number; users: number }>
  countries?: Array<{ country: string; users: number; sessions: number }>
  conversions?: Array<{ event: string; conversions: number; events: number }>
}

const seedData: AppData = {
  clients: [],
  meetings: [],
  leads: [],
  assetRequests: [],
  todos: [],
  clientNotes: [],
  teamMembers: [],
}

const adminNav = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'To-do', icon: ListTodo },
  { label: 'Notes', icon: Save },
  { label: 'Clients', icon: Users },
  { label: 'Accounts', icon: Briefcase },
  { label: 'Meetings', icon: CalendarClock },
  { label: 'Leads', icon: MessageSquareText },
  { label: 'Analytics', icon: BarChart3 },
  { label: 'AI Assistant', icon: Bot },
]

const leadStages: LeadStage[] = ['New', 'Contacted', 'Meeting Booked', 'Requirements', 'Proposal', 'Won', 'Lost']
const requestKinds: RequestKind[] = ['Logo', 'Reference Website', 'Content', 'Images', 'Other']
const DAY_MS = 24 * 60 * 60 * 1000

const slug = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `item-${Date.now()}`

const formatInr = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0)

const scrubAiText = (value: unknown) =>
  String(value || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[phone]')
    .replace(/https:\/\/meet\.google\.com\/[a-z0-9-]+/gi, '[meet-link]')
    .replace(/https:\/\/(?:drive|docs)\.google\.com\/\S+/gi, '[private-link]')

function buildAiContext(data: AppData) {
  const clients = Array.isArray(data.clients) ? data.clients : []
  const leads = Array.isArray(data.leads) ? data.leads : []
  const meetings = Array.isArray(data.meetings) ? data.meetings : []
  const assetRequests = Array.isArray(data.assetRequests) ? data.assetRequests : []
  const todos = visibleTodos(data.todos)

  return {
    clients: clients.map((client) => ({
      id: scrubAiText(client.id),
      name: scrubAiText(client.name),
      website: scrubAiText(client.website),
      project: scrubAiText(client.project),
      status: scrubAiText(client.status),
      progress: scrubAiText(client.progress),
      amount: Number(client.amount || 0),
      advancePaid: Boolean(client.advancePaid),
    })),
    leads: leads.map((lead) => ({
      id: scrubAiText(lead.id),
      name: scrubAiText(lead.name),
      website: scrubAiText(lead.website),
      stage: scrubAiText(lead.stage),
      requirements: scrubAiText(lead.requirements),
    })),
    meetings: meetings.map((meeting) => ({
      id: scrubAiText(meeting.id),
      clientName: scrubAiText(meeting.clientName),
      website: scrubAiText(meeting.website),
      notes: scrubAiText(meeting.notes),
      date: scrubAiText(meeting.date),
      time: scrubAiText(meeting.time),
    })),
    assetRequests: assetRequests.map((request) => ({
      id: scrubAiText(request.id),
      clientId: scrubAiText(request.clientId),
      kind: scrubAiText(request.kind),
      title: scrubAiText(request.title),
      instructions: scrubAiText(request.instructions),
      status: scrubAiText(request.status),
    })),
    todos: todos.map((todo) => ({
      id: scrubAiText(todo.id),
      title: scrubAiText(todo.title),
      cadence: scrubAiText(todo.cadence),
      assignee: scrubAiText(todo.assignee),
      completed: Boolean(todo.completedAt),
    })),
    clientNotes: (Array.isArray(data.clientNotes) ? data.clientNotes : []).map((note) => ({
      id: scrubAiText(note.id),
      clientName: scrubAiText(note.clientName),
      notes: scrubAiText(note.notes),
      tasks: Array.isArray(note.tasks) ? note.tasks.map((task) => ({
        title: scrubAiText(task.title),
        completed: Boolean(task.completedAt),
      })) : [],
    })),
    teamMembers: (Array.isArray(data.teamMembers) ? data.teamMembers : []).map(scrubAiText),
  }
}

function visibleTodos(todos: TodoItem[] = []) {
  const now = Date.now()
  return todos
    .filter((todo) => !todo.completedAt || now - new Date(todo.completedAt).getTime() < DAY_MS)
    .sort((first, second) => {
      if (Boolean(first.completedAt) !== Boolean(second.completedAt)) return first.completedAt ? 1 : -1
      const firstTime = new Date(first.completedAt || first.createdAt).getTime()
      const secondTime = new Date(second.completedAt || second.createdAt).getTime()
      return secondTime - firstTime
    })
}

function normalizeData(value: Partial<AppData> | null | undefined): AppData {
  const clientNotes = Array.isArray(value?.clientNotes)
    ? value.clientNotes
        .filter((note) => typeof note.clientName === 'string')
        .map((note) => ({
          id: note.id || `client-note-${Date.now()}`,
          clientName: note.clientName || 'Unnamed client',
          tasks: Array.isArray(note.tasks) ? note.tasks : [],
          notes: note.notes || '',
          createdAt: note.createdAt || new Date().toISOString(),
          updatedAt: note.updatedAt || note.createdAt || new Date().toISOString(),
        }))
    : []

  return {
    clients: Array.isArray(value?.clients) ? value.clients : [],
    meetings: Array.isArray(value?.meetings) ? value.meetings : [],
    leads: Array.isArray(value?.leads) ? value.leads : [],
    assetRequests: Array.isArray(value?.assetRequests) ? value.assetRequests : [],
    todos: visibleTodos(Array.isArray(value?.todos) ? value.todos : []),
    clientNotes,
    teamMembers: Array.isArray(value?.teamMembers) ? value.teamMembers.filter(Boolean) : [],
  }
}

function aiEndpoint() {
  if (AI_ENDPOINT) return AI_ENDPOINT
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'https://webstra-erp.vercel.app/api/ai'
  }
  return '/api/ai'
}

function analyticsEndpoint() {
  if (ANALYTICS_ENDPOINT) return ANALYTICS_ENDPOINT
  if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
    return 'https://webstra-erp.vercel.app/api/analytics'
  }
  return '/api/analytics'
}

function loadData(): AppData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? normalizeData(JSON.parse(saved)) : seedData
  } catch {
    return seedData
  }
}

function loadSession(): Session | null {
  try {
    const saved = localStorage.getItem(SESSION_KEY)
    return saved ? JSON.parse(saved) : null
  } catch {
    return null
  }
}

function sessionIsValid(session: Session | null, data: AppData) {
  if (!session) return false
  if (session.role === 'Admin') return session.username === 'admin@gmail.com' && session.passwordSnapshot === 'Admin123'

  const client = data.clients.find((item) => item.id === session.clientId && item.username === session.username)
  return Boolean(client && client.password === session.passwordSnapshot)
}

async function postToSheets(action: string, payload: unknown) {
  if (!ENDPOINT) return null
  const response = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload }),
  })
  return response.json()
}

async function readPortalState() {
  if (!ENDPOINT) return null
  const response = await fetch(`${ENDPOINT}?action=portalState`)
  return response.json()
}

async function readBackendState() {
  const supabaseState = await readSupabaseState<AppData>().catch(() => null)
  if (supabaseState && Array.isArray(supabaseState.clients) && Array.isArray(supabaseState.meetings) && Array.isArray(supabaseState.leads) && Array.isArray(supabaseState.assetRequests)) return normalizeData(supabaseState)

  const sheetsState = await readPortalState().catch(() => null)
  if (sheetsState?.ok && sheetsState.data && Array.isArray(sheetsState.data.clients)) return normalizeData(sheetsState.data as AppData)

  return null
}

function App() {
  const [session, setSession] = useState<Session | null>(() => loadSession())
  const [data, setData] = useState<AppData>(() => loadData())
  const [active, setActive] = useState('Dashboard')

  useEffect(() => {
    const gaWindow = window as Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
    gaWindow.dataLayer = gaWindow.dataLayer || []
    gaWindow.gtag = (...args: unknown[]) => gaWindow.dataLayer?.push(args)
    gaWindow.gtag('js', new Date())
    gaWindow.gtag('config', GA_MEASUREMENT_ID)

    if (!document.querySelector(`script[src*="${GA_MEASUREMENT_ID}"]`)) {
      const script = document.createElement('script')
      script.async = true
      script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`
      document.head.appendChild(script)
    }
  }, [])

  useEffect(() => {
    readBackendState()
      .then((result) => {
        if (result) setData(result)
      })
      .catch(() => null)
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  useEffect(() => {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else localStorage.removeItem(SESSION_KEY)
  }, [session])

  const activeSession = sessionIsValid(session, data) ? session : null

  useEffect(() => {
    if (session && !activeSession) localStorage.removeItem(SESSION_KEY)
  }, [activeSession, session])

  async function saveData(next: AppData, action = 'savePortalState') {
    const normalized = normalizeData(next)
    setData(normalized)
    await saveSupabaseState(normalized).catch(() => null)
    await postToSheets(action, normalized).catch(() => null)
  }

  useEffect(() => {
    const timer = window.setInterval(() => {
      setData((current) => {
        const normalized = normalizeData(current)
        if (normalized.todos.length === current.todos.length) return current
        saveSupabaseState(normalized).catch(() => null)
        postToSheets('savePortalState', normalized).catch(() => null)
        return normalized
      })
    }, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])

  async function login(username: string, password: string) {
    if (username === 'admin@gmail.com' && password === 'Admin123') {
      setSession({ role: 'Admin', username, passwordSnapshot: password })
      return
    }

    const client = data.clients.find((item) => item.username === username && item.password === password)
    if (client) {
      setSession({ role: 'Client', username, clientId: client.id, passwordSnapshot: password })
      return
    }

    const result = await postToSheets('portalLogin', { username, password }).catch(() => null)
    if (result?.ok && result.session) setSession({ ...result.session, passwordSnapshot: password })
    else throw new Error('Invalid login credentials.')
  }

  if (!activeSession) return <LoginScreen onLogin={login} />

  const client = activeSession.role === 'Client' ? data.clients.find((item) => item.id === activeSession.clientId) : undefined

  return (
    <main className="min-h-screen bg-[#f7f8fb] text-slate-950">
      <div className="mx-auto flex max-w-[1480px]">
        <aside className="sticky top-0 hidden h-screen w-72 border-r border-slate-200 bg-white/80 px-5 py-6 backdrop-blur-xl lg:block">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-lg bg-slate-950 text-white shadow-sm">
              <Command size={19} />
            </div>
            <div>
              <p className="text-sm font-semibold">Webstra ERP</p>
              <p className="text-xs text-slate-500">{activeSession.role} portal</p>
            </div>
          </div>

          {activeSession.role === 'Admin' ? (
            <nav className="mt-8 space-y-1">
              {adminNav.map(({ label, icon: Icon }) => (
                <button key={label} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active === label ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'}`} onClick={() => setActive(label)}>
                  <Icon size={18} />
                  {label}
                </button>
              ))}
            </nav>
          ) : (
            <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Client</p>
              <p className="mt-1 font-semibold">{client?.name}</p>
              <p className="mt-2 text-xs leading-5 text-slate-500">Upload requested resources and check meeting/project details.</p>
            </div>
          )}

          <button className="absolute bottom-6 left-5 right-5 flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" onClick={() => setSession(null)}>
            <LogOut size={17} />
            Sign out
          </button>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/75 px-5 py-4 backdrop-blur-xl lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">
                  <Sparkles size={14} />
                  Working Webstra operating portal
                </div>
                <h1 className="mt-1 text-2xl font-semibold tracking-normal text-slate-950 lg:text-3xl">
                  {activeSession.role === 'Admin' ? active : `${client?.name ?? 'Client'} Portal`}
                </h1>
              </div>
              <span className="rounded-md bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white">{activeSession.username}</span>
            </div>
          </header>
          {activeSession.role === 'Admin' && (
            <nav className="flex gap-2 overflow-x-auto border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl lg:hidden">
              {adminNav.map(({ label, icon: Icon }) => (
                <button key={label} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${active === label ? 'bg-slate-950 text-white' : 'border border-slate-200 bg-white text-slate-600'}`} onClick={() => setActive(label)}>
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </nav>
          )}

          <motion.div key={`${activeSession.role}-${active}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-5 lg:p-8">
            {activeSession.role === 'Admin' ? (
              <AdminPanel active={active} setActive={setActive} data={data} saveData={saveData} />
            ) : (
              <ClientPortal client={client} data={data} saveData={saveData} />
            )}
          </motion.div>
        </section>
      </div>
    </main>
  )
}

function LoginScreen({ onLogin }: { onLogin: (username: string, password: string) => Promise<void> }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    setBusy(true)
    setError('')
    try {
      await onLogin(username, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f8fb] p-5 text-slate-950">
      <section className="panel w-full max-w-md p-6">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-lg bg-slate-950 text-white"><Command size={20} /></div>
          <div>
            <p className="text-sm font-semibold text-slate-500">Webstra ERP</p>
            <h1 className="text-2xl font-semibold tracking-normal">Sign in</h1>
          </div>
        </div>
        <div className="mt-6 space-y-3">
          <input className="erp-input w-full" placeholder="Username or email" value={username} onChange={(event) => setUsername(event.target.value)} />
          <input className="erp-input w-full" type="password" placeholder="Password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>
        <label className="mt-5 flex gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          <input className="mt-1 size-4 shrink-0" type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
          <span>I have read and agreed to Webstra terms and conditions, project communication rules, upload requirements, and client contract terms.</span>
        </label>
        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
        <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300" disabled={!agreed || !username || !password || busy} onClick={submit}>
          <ShieldCheck size={17} />
          {busy ? 'Checking...' : 'Sign in'}
        </button>
      </section>
    </main>
  )
}

function AdminPanel({ active, setActive, data, saveData }: { active: string; setActive: (value: string) => void; data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const openLeads = data.leads.filter((lead) => !['Won', 'Lost'].includes(lead.stage)).length
  const openTodos = visibleTodos(data.todos).filter((todo) => !todo.completedAt).length
  const doneTodos = visibleTodos(data.todos).filter((todo) => todo.completedAt).length
  if (active === 'To-do') return <TodoAdmin data={data} saveData={saveData} />
  if (active === 'Notes') return <ClientNotesAdmin data={data} saveData={saveData} />
  if (active === 'Clients') return <ClientsAdmin data={data} saveData={saveData} />
  if (active === 'Accounts') return <AccountsAdmin data={data} saveData={saveData} />
  if (active === 'Meetings') return <MeetingsAdmin data={data} saveData={saveData} />
  if (active === 'Leads') return <LeadsAdmin data={data} saveData={saveData} />
  if (active === 'Analytics') return <AnalyticsSetup />
  if (active === 'AI Assistant') return <AiAssistant data={data} />

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Clients" value={String(data.clients.length)} note="Login portals created" />
        <StatCard icon={MessageSquareText} label="Open leads" value={String(openLeads)} note="Pipeline active" />
        <StatCard icon={CalendarClock} label="Meetings" value={String(data.meetings.length)} note="Meet links stored" />
        <StatCard icon={ListTodo} label="To-do" value={String(openTodos)} note={`${doneTodos} completed today`} />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        <section className="panel p-5">
          <h2 className="section-title">What to do next</h2>
          <div className="mt-5 grid gap-3">
            <QueueButton label="Add today's task" value="To-do" onClick={() => setActive('To-do')} />
            <QueueButton label="Add client notes" value="Notes" onClick={() => setActive('Notes')} />
            <QueueButton label="Create a client login" value="Clients" onClick={() => setActive('Clients')} />
            <QueueButton label="Add a meeting" value="GMeet" onClick={() => setActive('Meetings')} />
            <QueueButton label="Update lead requirements" value="Leads" onClick={() => setActive('Leads')} />
            <QueueButton label="Prepare Google Analytics" value="Setup" onClick={() => setActive('Analytics')} />
          </div>
        </section>
        <section className="panel p-5">
          <h2 className="section-title">Recent leads</h2>
          <div className="mt-5 space-y-3">
            {data.leads.slice(0, 5).map((lead) => (
              <div key={lead.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold">{lead.name}</p>
                  <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{lead.stage}</span>
                </div>
                <p className="mt-2 text-sm text-slate-500">{lead.requirements || 'No requirements added yet.'}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}

function TodoAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [title, setTitle] = useState('')
  const [cadence, setCadence] = useState<'Daily' | 'Weekly'>('Daily')
  const [assignee, setAssignee] = useState(data.teamMembers[0] ?? '')
  const [memberName, setMemberName] = useState('')
  const todos = visibleTodos(data.todos)
  const activeTodos = todos.filter((todo) => !todo.completedAt)
  const completedTodos = todos.filter((todo) => todo.completedAt)
  const teamMembers = data.teamMembers

  useEffect(() => {
    if (!assignee && teamMembers[0]) setAssignee(teamMembers[0])
  }, [assignee, teamMembers])

  async function addMember() {
    const cleanName = memberName.trim()
    if (!cleanName || teamMembers.includes(cleanName)) return
    await saveData({ ...data, teamMembers: [...teamMembers, cleanName] }, 'savePortalState')
    setAssignee(cleanName)
    setMemberName('')
  }

  async function removeMember(name: string) {
    if (!window.confirm(`Remove "${name}" from the to-do team? Existing tasks will become unassigned.`)) return
    await saveData({
      ...data,
      teamMembers: teamMembers.filter((member) => member !== name),
      todos: data.todos.map((todo) => todo.assignee === name ? { ...todo, assignee: '' } : todo),
    }, 'savePortalState')
    if (assignee === name) setAssignee('')
  }

  async function addTodo() {
    const cleanTitle = title.trim()
    if (!cleanTitle) return
    const todo: TodoItem = {
      id: `todo-${Date.now()}`,
      title: cleanTitle,
      cadence,
      assignee,
      createdAt: new Date().toISOString(),
    }
    await saveData({ ...data, todos: [todo, ...todos] }, 'savePortalState')
    setTitle('')
  }

  async function completeTodo(todo: TodoItem) {
    await saveData({
      ...data,
      todos: visibleTodos(data.todos).map((item) => item.id === todo.id ? { ...item, completedAt: new Date().toISOString() } : item),
    }, 'savePortalState')
  }

  async function restoreTodo(todo: TodoItem) {
    await saveData({
      ...data,
      todos: visibleTodos(data.todos).map((item) => item.id === todo.id ? { ...item, completedAt: undefined } : item),
    }, 'savePortalState')
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5">
        <h2 className="section-title">Admin to-do list</h2>
        <p className="section-subtitle">Create people, assign work, and tick tasks when finished.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_auto]">
          <input className="erp-input" placeholder="Add person name" value={memberName} onChange={(event) => setMemberName(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter') addMember()
          }} />
          <button className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" onClick={addMember}>
            <Plus size={17} />
            Add person
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {!teamMembers.length && <span className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-sm text-slate-500">No people added yet.</span>}
          {teamMembers.map((member) => (
            <span key={member} className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-700">
              {member}
              <button className="text-slate-400 hover:text-rose-600" onClick={() => removeMember(member)} aria-label={`Remove ${member}`}>x</button>
            </span>
          ))}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-[1fr_180px_160px_auto]">
          <input className="erp-input" placeholder="Add a task" value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter') addTodo()
          }} />
          <select className="erp-input" value={assignee} onChange={(event) => setAssignee(event.target.value)}>
            <option value="">Unassigned</option>
            {teamMembers.map((member) => <option key={member} value={member}>{member}</option>)}
          </select>
          <select className="erp-input" value={cadence} onChange={(event) => setCadence(event.target.value as 'Daily' | 'Weekly')}>
            <option>Daily</option>
            <option>Weekly</option>
          </select>
          <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addTodo}>
            <Plus size={17} />
            Add task
          </button>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-slate-200 p-5">
          <h2 className="section-title">Assigned work</h2>
          <p className="section-subtitle">{activeTodos.length ? `${activeTodos.length} task${activeTodos.length === 1 ? '' : 's'} pending` : 'Nothing pending right now.'}</p>
        </div>
        <div className="grid gap-4 p-4 lg:grid-cols-2">
          {!activeTodos.length && <p className="p-5 text-sm text-slate-500">Add a task above to start the checklist.</p>}
          {[...teamMembers, 'Unassigned'].map((member) => {
            const memberTodos = activeTodos.filter((todo) => (todo.assignee || 'Unassigned') === member)
            if (!memberTodos.length) return null
            return (
              <div key={member} className="overflow-hidden rounded-lg border border-slate-200">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="text-sm font-semibold">{member}</p>
                </div>
                <div className="divide-y divide-slate-200">
                  {memberTodos.map((todo) => (
                    <TodoRow key={todo.id} todo={todo} onCheck={() => completeTodo(todo)} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-slate-200 p-5">
          <h2 className="section-title">Completed for 24 hours</h2>
          <p className="section-subtitle">These stay at the bottom today, then clear automatically.</p>
        </div>
        <div className="divide-y divide-slate-200">
          {!completedTodos.length && <p className="p-5 text-sm text-slate-500">Completed tasks will appear here.</p>}
          {completedTodos.map((todo) => (
            <TodoRow key={todo.id} todo={todo} onCheck={() => restoreTodo(todo)} completed />
          ))}
        </div>
      </section>
    </div>
  )
}

function TodoRow({ todo, onCheck, completed = false }: { todo: TodoItem; onCheck: () => void; completed?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-4 bg-white p-4 ${completed ? 'text-slate-400' : 'text-slate-800'}`}>
      <div className="flex min-w-0 items-center gap-3">
        <button className={`grid size-9 shrink-0 place-items-center rounded-lg border ${completed ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-white text-slate-500 hover:border-slate-950 hover:text-slate-950'}`} onClick={onCheck} aria-label={completed ? 'Restore task' : 'Complete task'}>
          {completed && <Check size={17} />}
        </button>
        <div className="min-w-0">
          <p className={`truncate text-sm font-semibold ${completed ? 'line-through' : ''}`}>{todo.title}</p>
          <p className="mt-1 text-xs font-medium text-slate-500">{todo.assignee || 'Unassigned'} - {todo.cadence} task</p>
        </div>
      </div>
      <span className={`rounded-md px-2 py-1 text-xs font-semibold ${completed ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
        {completed ? 'Done' : 'Pending'}
      </span>
    </div>
  )
}

function ClientNotesAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [clientName, setClientName] = useState('')
  const [notes, setNotes] = useState('')
  const sortedClientNotes = [...data.clientNotes].sort((first, second) => new Date(second.updatedAt || second.createdAt).getTime() - new Date(first.updatedAt || first.createdAt).getTime())

  async function addClientNote() {
    const cleanName = clientName.trim()
    if (!cleanName) return
    const now = new Date().toISOString()
    const note: ClientNote = {
      id: `client-note-${Date.now()}`,
      clientName: cleanName,
      tasks: [],
      notes: notes.trim(),
      createdAt: now,
      updatedAt: now,
    }
    await saveData({ ...data, clientNotes: [note, ...data.clientNotes] }, 'savePortalState')
    setClientName('')
    setNotes('')
  }

  async function updateClientNote(note: ClientNote, patch: Partial<ClientNote>) {
    const updated: ClientNote = { ...note, ...patch, updatedAt: new Date().toISOString() }
    await saveData({ ...data, clientNotes: data.clientNotes.map((item) => item.id === note.id ? updated : item) }, 'savePortalState')
  }

  async function addTask(note: ClientNote, title: string) {
    const cleanTitle = title.trim()
    if (!cleanTitle) return
    const task: ClientTask = { id: `client-task-${Date.now()}`, title: cleanTitle }
    await updateClientNote(note, { tasks: [task, ...(note.tasks || [])] })
  }

  async function toggleTask(note: ClientNote, task: ClientTask) {
    await updateClientNote(note, {
      tasks: (note.tasks || []).map((item) => item.id === task.id ? { ...item, completedAt: item.completedAt ? undefined : new Date().toISOString() } : item),
    })
  }

  async function deleteTask(note: ClientNote, task: ClientTask) {
    await updateClientNote(note, { tasks: (note.tasks || []).filter((item) => item.id !== task.id) })
  }

  async function deleteClientNote(note: ClientNote) {
    if (!window.confirm(`Delete "${note.clientName}" from client notes?`)) return
    await saveData({ ...data, clientNotes: data.clientNotes.filter((item) => item.id !== note.id) }, 'savePortalState')
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5">
        <h2 className="section-title">Client notes</h2>
        <p className="section-subtitle">Add clients manually here. This list is separate from the ERP client login list.</p>
        <div className="mt-5 grid gap-3 lg:grid-cols-[1fr_auto]">
          <input className="erp-input" placeholder="Client name" value={clientName} onChange={(event) => setClientName(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter') addClientNote()
          }} />
          <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300" onClick={addClientNote} disabled={!clientName.trim()}>
            <Plus size={17} />
            Add client
          </button>
          <textarea className="erp-input min-h-28 lg:col-span-2" placeholder="Notes section" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {!sortedClientNotes.length && <section className="panel p-5 text-sm text-slate-500">No manual client notes yet.</section>}
        {sortedClientNotes.map((note) => (
          <ClientNoteCard
            key={note.id}
            note={note}
            onUpdate={updateClientNote}
            onAddTask={addTask}
            onToggleTask={toggleTask}
            onDeleteTask={deleteTask}
            onDeleteClient={deleteClientNote}
          />
        ))}
      </div>
    </div>
  )
}

function ClientNoteCard({
  note,
  onUpdate,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onDeleteClient,
}: {
  note: ClientNote
  onUpdate: (note: ClientNote, patch: Partial<ClientNote>) => void
  onAddTask: (note: ClientNote, title: string) => void
  onToggleTask: (note: ClientNote, task: ClientTask) => void
  onDeleteTask: (note: ClientNote, task: ClientTask) => void
  onDeleteClient: (note: ClientNote) => void
}) {
  const activeTasks = (note.tasks || []).filter((task) => !task.completedAt)
  const completedTasks = (note.tasks || []).filter((task) => task.completedAt)
  const [localTask, setLocalTask] = useState('')

  async function submitTask() {
    await onAddTask(note, localTask)
    setLocalTask('')
  }

  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-400">Client name</p>
            <input className="erp-input w-full font-semibold" value={note.clientName} onChange={(event) => onUpdate(note, { clientName: event.target.value })} />
          </div>
          <button className="grid size-10 shrink-0 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700" onClick={() => onDeleteClient(note)} aria-label="Delete client notes">
            <Trash2 size={17} />
          </button>
        </div>
      </div>

      <div className="space-y-5 p-5">
        <div>
          <h3 className="text-sm font-semibold">To-do list for that client</h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
            <input className="erp-input" placeholder="Add task for this client" value={localTask} onChange={(event) => setLocalTask(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'Enter') submitTask()
            }} />
            <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={submitTask}>
              <Plus size={17} />
              Add task
            </button>
          </div>
          <div className="mt-3 overflow-hidden rounded-lg border border-slate-200">
            {[...activeTasks, ...completedTasks].map((task) => (
              <div key={task.id} className={`flex items-center justify-between gap-3 border-b border-slate-100 p-3 last:border-b-0 ${task.completedAt ? 'bg-slate-50 text-slate-400' : 'bg-white text-slate-800'}`}>
                <button className={`grid size-8 shrink-0 place-items-center rounded-lg border ${task.completedAt ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-300 text-slate-500'}`} onClick={() => onToggleTask(note, task)} aria-label={task.completedAt ? 'Restore client task' : 'Complete client task'}>
                  {task.completedAt && <Check size={16} />}
                </button>
                <p className={`min-w-0 flex-1 text-sm font-semibold ${task.completedAt ? 'line-through' : ''}`}>{task.title}</p>
                <button className="grid size-8 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" onClick={() => onDeleteTask(note, task)} aria-label="Delete client task">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {!note.tasks.length && <p className="p-4 text-sm text-slate-500">No tasks added for this client.</p>}
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold">Notes section</h3>
          <textarea className="erp-input mt-3 min-h-36 w-full" placeholder="Write notes for this client" value={note.notes} onChange={(event) => onUpdate(note, { notes: event.target.value })} />
        </div>
      </div>
    </section>
  )
}

function ClientsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [draft, setDraft] = useState({ name: '', username: '', password: '', phone: '', website: '', project: 'Website project', portalNote: '', amount: 0, progress: 'Project created' })
  const [requestDraft, setRequestDraft] = useState({ clientId: data.clients[0]?.id ?? '', kind: 'Logo' as RequestKind, title: '', instructions: '', adminFileName: '', adminFileDataUrl: '' })
  const [notice, setNotice] = useState('')

  async function addClient() {
    const id = slug(draft.name || draft.username)
    const client: Client = { id, status: 'Created', advancePaid: false, advanceReference: '', ...draft }
    await saveData({ ...data, clients: [client, ...data.clients] }, 'createClient')
    setDraft({ name: '', username: '', password: '', phone: '', website: '', project: 'Website project', portalNote: '', amount: 0, progress: 'Project created' })
    setRequestDraft((current) => ({ ...current, clientId: current.clientId || id }))
  }

  async function addRequest() {
    if (!requestDraft.clientId) {
      setNotice('Create a client first, then send the resource request.')
      window.setTimeout(() => setNotice(''), 3500)
      return
    }
    const request: AssetRequest = { id: `asset-${Date.now()}`, status: 'Requested', responseText: '', fileName: '', fileDataUrl: '', ...requestDraft }
    await saveData({ ...data, assetRequests: [request, ...data.assetRequests] }, 'createAssetRequest')
    setRequestDraft({ clientId: requestDraft.clientId, kind: 'Logo', title: '', instructions: '', adminFileName: '', adminFileDataUrl: '' })
    setNotice('Resource request sent to the client portal.')
    window.setTimeout(() => setNotice(''), 3500)
  }

  async function updateClient(client: Client, patch: Partial<Client>) {
    const updated = { ...client, ...patch }
    await saveData({ ...data, clients: data.clients.map((item) => item.id === client.id ? updated : item) }, 'updateClient')
  }

  return (
    <div className="space-y-6">
      <section className="panel p-5">
        <h2 className="section-title">Add client login</h2>
        <p className="section-subtitle">Create the credentials the client will use to open their own portal.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <input className="erp-input" placeholder="Client name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          <input className="erp-input" placeholder="Client username" value={draft.username} onChange={(event) => setDraft({ ...draft, username: event.target.value })} />
          <input className="erp-input" placeholder="Client password" value={draft.password} onChange={(event) => setDraft({ ...draft, password: event.target.value })} />
          <input className="erp-input" placeholder="Phone number" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
          <input className="erp-input" placeholder="Website" value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} />
          <input className="erp-input" placeholder="Project" value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })} />
          <input className="erp-input" type="number" placeholder="Amount charged" value={draft.amount || ''} onChange={(event) => setDraft({ ...draft, amount: Number(event.target.value) })} />
          <input className="erp-input" placeholder="Project progress" value={draft.progress} onChange={(event) => setDraft({ ...draft, progress: event.target.value })} />
          <textarea className="erp-input min-h-24 md:col-span-3" placeholder="Portal note for the client" value={draft.portalNote} onChange={(event) => setDraft({ ...draft, portalNote: event.target.value })} />
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addClient}>
          <Plus size={17} />
          Add client
        </button>
      </section>

      <section className="panel p-5">
        <h2 className="section-title">Ask client for resources</h2>
        <p className="section-subtitle">Requests show up inside the selected client portal.</p>
        {notice && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
            <Check size={17} />
            {notice}
          </div>
        )}
        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <select className="erp-input" value={requestDraft.clientId} onChange={(event) => setRequestDraft({ ...requestDraft, clientId: event.target.value })}>
            {!data.clients.length && <option value="">No clients yet</option>}
            {data.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          <select className="erp-input" value={requestDraft.kind} onChange={(event) => setRequestDraft({ ...requestDraft, kind: event.target.value as RequestKind })}>
            {requestKinds.map((kind) => <option key={kind}>{kind}</option>)}
          </select>
          <input className="erp-input" placeholder="Request title" value={requestDraft.title} onChange={(event) => setRequestDraft({ ...requestDraft, title: event.target.value })} />
          <input className="erp-input" placeholder="Instructions" value={requestDraft.instructions} onChange={(event) => setRequestDraft({ ...requestDraft, instructions: event.target.value })} />
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
            <Upload size={17} />
            {requestDraft.adminFileName || 'Attach admin asset'}
            <input className="hidden" type="file" onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => setRequestDraft({ ...requestDraft, adminFileName: file.name, adminFileDataUrl: String(reader.result) })
              reader.readAsDataURL(file)
            }} />
          </label>
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addRequest}>
          <FileUp size={17} />
          Send request
        </button>
      </section>

      <ClientTable clients={data.clients} onUpdateClient={updateClient} />
    </div>
  )
}

function ClientTable({ clients, onUpdateClient }: { clients: Client[]; onUpdateClient: (client: Client, patch: Partial<Client>) => void }) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">Client portals</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr><th className="px-5 py-4">Client</th><th className="px-5 py-4">Login</th><th className="px-5 py-4">Amount</th><th className="px-5 py-4">Advance</th><th className="px-5 py-4">Progress</th><th className="px-5 py-4">Project</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {clients.map((client) => (
              <tr key={client.id} className="bg-white">
                <td className="px-5 py-4 font-semibold">{client.name}</td>
                <td className="px-5 py-4">{client.username}</td>
                <td className="px-5 py-4">{formatInr(client.amount)}</td>
                <td className="px-5 py-4"><span className={`health ${client.advancePaid ? 'green' : 'yellow'}`}>{client.advancePaid ? 'Paid' : 'Pending'}</span></td>
                <td className="px-5 py-4"><input className="erp-input min-w-52" value={client.progress} onChange={(event) => onUpdateClient(client, { progress: event.target.value })} /></td>
                <td className="px-5 py-4">{client.project}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function AccountsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  async function verifyAdvance(client: Client) {
    await saveData({
      ...data,
      clients: data.clients.map((item) => item.id === client.id ? { ...item, advancePaid: true, advanceReference: item.advanceReference || 'Admin verified' } : item),
    }, 'verifyAdvance')
  }

  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">Accounts management</h2>
        <p className="section-subtitle">Track charged amount, 50% advance, balance, and payment verification for each client.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr><th className="px-5 py-4">Client</th><th className="px-5 py-4">Total</th><th className="px-5 py-4">Advance 50%</th><th className="px-5 py-4">Balance</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Action</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.clients.map((client) => {
              const advance = Math.round((client.amount || 0) * 0.5)
              return (
                <tr key={client.id} className="bg-white">
                  <td className="px-5 py-4 font-semibold">{client.name}</td>
                  <td className="px-5 py-4">{formatInr(client.amount)}</td>
                  <td className="px-5 py-4">{formatInr(advance)}</td>
                  <td className="px-5 py-4">{formatInr((client.amount || 0) - (client.advancePaid ? advance : 0))}</td>
                  <td className="px-5 py-4"><span className={`health ${client.advancePaid ? 'green' : 'yellow'}`}>{client.advancePaid ? 'Verified' : 'Pending'}</span></td>
                  <td className="px-5 py-4">
                    <button className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-semibold text-white" onClick={() => verifyAdvance(client)}>Verify advance</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MeetingsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [draft, setDraft] = useState({ clientName: '', phone: '', meetLink: '', website: '', notes: '', date: '', time: '' })
  async function addMeeting() {
    const meeting: Meeting = { id: `meeting-${Date.now()}`, ...draft }
    await saveData({ ...data, meetings: [meeting, ...data.meetings] }, 'createMeeting')
    setDraft({ clientName: '', phone: '', meetLink: '', website: '', notes: '', date: '', time: '' })
  }
  async function updateMeeting(meeting: Meeting) {
    await saveData({ ...data, meetings: data.meetings.map((item) => item.id === meeting.id ? meeting : item) }, 'createMeeting')
  }
  return (
    <div className="space-y-6">
      <section className="panel p-5">
        <h2 className="section-title">Add new meeting</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          <input className="erp-input" placeholder="Name of client" value={draft.clientName} onChange={(event) => setDraft({ ...draft, clientName: event.target.value })} />
          <input className="erp-input" placeholder="Phone number" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
          <input className="erp-input" placeholder="Google Meet link" value={draft.meetLink} onChange={(event) => setDraft({ ...draft, meetLink: event.target.value })} />
          <input className="erp-input" placeholder="Their website" value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} />
          <input className="erp-input" placeholder="Date, e.g. Third June" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
          <input className="erp-input" placeholder="Time, e.g. 5:30 p.m." value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
          <input className="erp-input" placeholder="Notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addMeeting}>
          <Plus size={17} />
          Add meeting
        </button>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.meetings.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} onSave={updateMeeting} />)}
      </div>
    </div>
  )
}

function MeetingCard({ meeting, onSave }: { meeting: Meeting; onSave?: (meeting: Meeting) => void }) {
  const [draft, setDraft] = useState<Meeting>({ ...meeting, time: meeting.time || '' })
  const editable = Boolean(onSave)

  useEffect(() => {
    setDraft({ ...meeting, time: meeting.time || '' })
  }, [meeting])

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold">{meeting.clientName || 'Unnamed meeting'}</h3>
          <p className="mt-1 text-sm text-slate-500">{meeting.phone || 'No phone'} - {meeting.date || 'No date'}{meeting.time ? ` - ${meeting.time}` : ''}</p>
        </div>
        {meeting.meetLink && <a className="grid size-10 place-items-center rounded-lg bg-slate-950 text-white" href={meeting.meetLink} target="_blank" aria-label="Open Google Meet"><ArrowUpRight size={18} /></a>}
      </div>
      {editable ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <input className="erp-input" placeholder="Client name" value={draft.clientName} onChange={(event) => setDraft({ ...draft, clientName: event.target.value })} />
          <input className="erp-input" placeholder="Phone number" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
          <input className="erp-input" placeholder="Google Meet link" value={draft.meetLink} onChange={(event) => setDraft({ ...draft, meetLink: event.target.value })} />
          <input className="erp-input" placeholder="Website" value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} />
          <input className="erp-input" placeholder="Date, e.g. Fourth June" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
          <input className="erp-input" placeholder="Time, e.g. 5 p.m." value={draft.time || ''} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
          <textarea className="erp-input min-h-24 sm:col-span-2" placeholder="Notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
          <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white sm:col-span-2" onClick={() => onSave?.(draft)}>
            <Save size={17} />
            Save meeting
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-2 text-sm">
          <Row label="Website" value={meeting.website || '-'} />
          <Row label="Time" value={meeting.time || '-'} />
          <p className="rounded-lg bg-slate-50 p-3 text-slate-600">{meeting.notes || 'No notes'}</p>
        </div>
      )}
    </section>
  )
}

function LeadsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [draft, setDraft] = useState({ name: '', phone: '', website: '', stage: 'New' as LeadStage, requirements: '' })
  const [selectedId, setSelectedId] = useState(data.leads[0]?.id ?? '')
  const selected = data.leads.find((lead) => lead.id === selectedId) ?? data.leads[0]

  async function addLead() {
    const clientId = slug(draft.name)
    const lead: Lead = { id: `lead-${Date.now()}`, clientId, ...draft }
    const clientExists = data.clients.some((client) => client.id === clientId)
    const client: Client = { id: clientId, name: draft.name, username: clientId, password: `${clientId}123`, phone: draft.phone, website: draft.website, project: 'Lead project', status: draft.stage, portalNote: 'Please upload requested resources.', amount: 0, advancePaid: false, advanceReference: '', progress: draft.stage }
    await saveData({ ...data, leads: [lead, ...data.leads], clients: clientExists ? data.clients : [client, ...data.clients] }, 'createLead')
    setSelectedId(lead.id)
    setDraft({ name: '', phone: '', website: '', stage: 'New', requirements: '' })
  }

  async function updateLead(patch: Partial<Lead>) {
    if (!selected) return
    const nextLead = { ...selected, ...patch }
    await saveData({ ...data, leads: data.leads.map((lead) => lead.id === nextLead.id ? nextLead : lead) }, 'updateLead')
  }

  async function deleteLead(lead: Lead) {
    if (!window.confirm(`Delete lead "${lead.name}"? This will remove it from the admin lead list.`)) return
    const nextLeads = data.leads.filter((item) => item.id !== lead.id)
    await saveData({ ...data, leads: nextLeads }, 'updateLead')
    setSelectedId(nextLeads[0]?.id ?? '')
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
      <section className="panel p-5">
        <h2 className="section-title">Add new lead</h2>
        <div className="mt-5 space-y-3">
          <input className="erp-input w-full" placeholder="Lead / client name" value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
          <input className="erp-input w-full" placeholder="Phone" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} />
          <input className="erp-input w-full" placeholder="Website" value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} />
          <select className="erp-input w-full" value={draft.stage} onChange={(event) => setDraft({ ...draft, stage: event.target.value as LeadStage })}>{leadStages.map((stage) => <option key={stage}>{stage}</option>)}</select>
          <textarea className="erp-input min-h-28 w-full" placeholder="Requirements" value={draft.requirements} onChange={(event) => setDraft({ ...draft, requirements: event.target.value })} />
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addLead}><Plus size={17} />Add lead</button>
      </section>
      <section className="panel overflow-hidden">
        <div className="border-b border-slate-200 p-5">
          <h2 className="section-title">Lead details</h2>
          <p className="section-subtitle">Click a lead, update progress, and keep requirements in one place.</p>
        </div>
        <div className="grid md:grid-cols-[0.8fr_1.2fr]">
          <div className="max-h-[520px] overflow-auto border-r border-slate-200">
            {data.leads.map((lead) => (
              <button key={lead.id} className={`block w-full border-b border-slate-100 p-4 text-left ${selected?.id === lead.id ? 'bg-slate-950 text-white' : 'bg-white'}`} onClick={() => setSelectedId(lead.id)}>
                <p className="font-semibold">{lead.name}</p>
                <p className={`mt-1 text-xs ${selected?.id === lead.id ? 'text-slate-300' : 'text-slate-500'}`}>{lead.stage}</p>
              </button>
            ))}
          </div>
          {selected && <div className="space-y-4 p-5">
            <Row label="Phone" value={selected.phone || '-'} />
            <Row label="Website" value={selected.website || '-'} />
            <select className="erp-input w-full" value={selected.stage} onChange={(event) => updateLead({ stage: event.target.value as LeadStage })}>{leadStages.map((stage) => <option key={stage}>{stage}</option>)}</select>
            <textarea className="erp-input min-h-44 w-full" value={selected.requirements} onChange={(event) => updateLead({ requirements: event.target.value })} />
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-sm font-semibold">Client portal</p>
              <p className="mt-1 text-sm text-slate-500">This lead has a client portal. Resource uploads requested for this client will appear there.</p>
            </div>
            <button className="flex w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-100" onClick={() => deleteLead(selected)}>
              <Trash2 size={17} />
              Delete lead
            </button>
          </div>}
        </div>
      </section>
    </div>
  )
}

function AnalyticsSetup() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(analyticsEndpoint())
      .then((response) => response.json())
      .then((result) => setAnalytics(result))
      .catch((error) => setAnalytics({ ok: false, error: error instanceof Error ? error.message : 'Analytics request failed' }))
      .finally(() => setLoading(false))
  }, [])

  const setupItems = [
    'GA_PROPERTY_ID must be set to the GA4 numeric property ID for webstra.co.',
    'GA_OAUTH_CLIENT_ID and GA_OAUTH_CLIENT_SECRET must come from the Analytics OAuth client.',
    'GA_OAUTH_REFRESH_TOKEN must be a valid Google Analytics readonly refresh token.',
    'If this panel shows invalid_grant, the refresh token was revoked or expired and must be replaced in Webstra Vercel.',
  ]

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <div className="panel p-5">
        <h2 className="section-title">Google Analytics</h2>
        <p className="section-subtitle">Webstra tracking is installed. The dashboard below reads GA4 Data API reports when credentials are connected.</p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <StatCard icon={BarChart3} label="Measurement ID" value={GA_MEASUREMENT_ID} note="Webstra website" />
          <StatCard icon={Users} label="Users" value={loading ? '...' : String(analytics?.summary?.users ?? 0)} note={analytics?.range || 'Last 30 days'} />
          <StatCard icon={ShieldCheck} label="API status" value={analytics?.ok ? 'Live' : 'Setup'} note={analytics?.ok ? 'GA4 connected' : 'Needs credentials'} />
        </div>
      </div>
      {analytics?.ok && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard icon={Users} label="Sessions" value={String(analytics.summary?.sessions ?? 0)} note="Last 30 days" />
            <StatCard icon={Sparkles} label="Conversions" value={String(analytics.summary?.conversions ?? 0)} note="GA4 key events" />
            <StatCard icon={BarChart3} label="Reports" value="4" note="Sources, pages, countries, conversions" />
          </div>
          <AnalyticsTable title="Traffic Sources" rows={analytics.sources || []} columns={[['source', 'Source'], ['sessions', 'Sessions'], ['users', 'Users']]} />
          <AnalyticsTable title="Top Pages" rows={analytics.pages || []} columns={[['page', 'Page'], ['views', 'Views'], ['users', 'Users']]} />
          <AnalyticsTable title="Countries" rows={analytics.countries || []} columns={[['country', 'Country'], ['users', 'Users'], ['sessions', 'Sessions']]} />
          <AnalyticsTable title="Conversions" rows={analytics.conversions || []} columns={[['event', 'Event'], ['conversions', 'Conversions'], ['events', 'Events']]} />
        </>
      )}
      <div className="panel p-5">
        <h2 className="section-title">{analytics?.ok ? 'Connection details' : 'Needed to make this live'}</h2>
        {analytics?.error && <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {analytics.error === 'invalid_grant' ? 'Google Analytics token is invalid. Replace GA_OAUTH_REFRESH_TOKEN in Webstra Vercel with a fresh token.' : analytics.error}
        </p>}
        {analytics?.missing?.length ? <p className="mt-2 text-sm text-slate-500">Missing Vercel variables: {analytics.missing.join(', ')}</p> : null}
        <div className="mt-5 grid gap-3">
          {setupItems.map((item) => (
            <div key={item} className="flex gap-3 rounded-lg border border-slate-200 p-4 text-sm">
              <Check size={17} className="mt-0.5 shrink-0 text-emerald-600" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function AnalyticsTable({ title, rows, columns }: { title: string; rows: Array<Record<string, string | number>>; columns: Array<[string, string]> }) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">{title}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr>{columns.map((column) => <th key={column[0]} className="px-5 py-4">{column[1]}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((row, index) => (
              <tr key={`${title}-${index}`} className="bg-white">
                {columns.map((column) => <td key={column[0]} className="px-5 py-4">{row[column[0]]}</td>)}
              </tr>
            ))}
            {!rows.length && (
              <tr className="bg-white"><td className="px-5 py-5 text-slate-500" colSpan={columns.length}>No data returned yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function ClientPortal({ client, data, saveData }: { client?: Client; data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [paymentOpen, setPaymentOpen] = useState(false)
  if (!client) return <section className="panel p-5">Client not found.</section>
  const activeClient = client
  const requests = data.assetRequests.filter((request) => request.clientId === activeClient.id)
  const meetings = data.meetings.filter((meeting) => meeting.clientName.toLowerCase() === activeClient.name.toLowerCase())
  const advance = Math.round((activeClient.amount || 0) * 0.5)
  const balance = Math.max((activeClient.amount || 0) - (activeClient.advancePaid ? advance : 0), 0)

  async function submitRequest(request: AssetRequest, responseText: string, fileName: string, fileDataUrl: string) {
    const updated = { ...request, responseText, fileName, fileDataUrl, status: 'Submitted' as const }
    await saveData({ ...data, assetRequests: data.assetRequests.map((item) => item.id === request.id ? updated : item) }, 'submitAssetRequest')
  }

  async function markAdvancePaid(reference: string) {
    const updated: Client = { ...activeClient, advancePaid: true, advanceReference: reference || `UPI-${Date.now()}` }
    await saveData({ ...data, clients: data.clients.map((item) => item.id === activeClient.id ? updated : item) }, 'submitAdvancePayment')
    downloadReceipt(updated)
    setPaymentOpen(false)
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <p className="text-sm font-medium text-slate-500">{client.website || 'Client portal'}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-normal">{client.name}</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{client.portalNote || 'Your Webstra project resources and meetings will appear here.'}</p>
      </section>
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="panel p-5">
          <h2 className="section-title">Accounts</h2>
          <p className="section-subtitle">Advance is 50% of your listed project amount.</p>
          <div className="mt-5 space-y-3 text-sm">
            <Row label="Total amount" value={formatInr(client.amount)} />
            <Row label="Advance 50%" value={formatInr(advance)} />
            <Row label="Balance" value={formatInr(balance)} />
            <Row label="Project progress" value={client.progress || client.status} />
          </div>
          <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => setPaymentOpen(true)} disabled={client.advancePaid || !client.amount}>
            {client.advancePaid ? 'Advance paid' : 'Pay advance now'}
          </button>
          <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" onClick={() => downloadReceipt(client)}>
            Download receipt
          </button>
        </section>
        <section className="panel p-5">
          <h2 className="section-title">Requested resources</h2>
          <div className="mt-5 space-y-3">
            {requests.map((request) => <ClientRequestCard key={request.id} request={request} onSubmit={submitRequest} />)}
            {!requests.length && <p className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-500">No uploads requested yet.</p>}
          </div>
        </section>
        <section className="panel p-5">
          <h2 className="section-title">Meetings</h2>
          <div className="mt-5 space-y-3">
            {meetings.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} />)}
            {!meetings.length && <p className="rounded-lg border border-dashed border-slate-200 p-5 text-sm text-slate-500">No meetings added yet.</p>}
          </div>
        </section>
      </div>
      {paymentOpen && <PaymentModal client={client} amount={advance} onClose={() => setPaymentOpen(false)} onPaid={markAdvancePaid} />}
    </div>
  )
}

function ClientRequestCard({ request, onSubmit }: { request: AssetRequest; onSubmit: (request: AssetRequest, responseText: string, fileName: string, fileDataUrl: string) => void }) {
  const [responseText, setResponseText] = useState(request.responseText)
  const [fileName, setFileName] = useState(request.fileName)
  const [fileDataUrl, setFileDataUrl] = useState(request.fileDataUrl || '')
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{request.title || request.kind}</p>
          <p className="mt-1 text-sm text-slate-500">{request.instructions}</p>
        </div>
        <span className={`health ${request.status === 'Submitted' ? 'green' : 'yellow'}`}>{request.status}</span>
      </div>
      <div className="mt-4 grid gap-3">
        {request.adminFileDataUrl && <a className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" href={request.adminFileDataUrl} download={request.adminFileName || 'webstra-asset'}>
          <ArrowUpRight size={17} />
          Download admin asset
        </a>}
        <input className="erp-input" placeholder="Paste link / reference website / note" value={responseText} onChange={(event) => setResponseText(event.target.value)} />
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm font-semibold text-slate-600">
          <Upload size={17} />
          {fileName || 'Choose file placeholder'}
          <input className="hidden" type="file" onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            setFileName(file.name)
            const reader = new FileReader()
            reader.onload = () => setFileDataUrl(String(reader.result))
            reader.readAsDataURL(file)
          }} />
        </label>
        {request.fileDataUrl && <a className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" href={request.fileDataUrl} download={request.fileName || 'client-upload'}>
          <ArrowUpRight size={17} />
          Download submitted asset
        </a>}
        <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => onSubmit(request, responseText, fileName, fileDataUrl)}>
          <Save size={17} />
          Submit resource
        </button>
      </div>
    </div>
  )
}

function PaymentModal({ client, amount, onClose, onPaid }: { client: Client; amount: number; onClose: () => void; onPaid: (reference: string) => void }) {
  const [qrSrc, setQrSrc] = useState('')
  const [reference, setReference] = useState('')
  const upiLink = useMemo(() => {
    const params = new URLSearchParams({
      pa: UPI_ID,
      pn: 'Webstra Co',
      am: String(amount),
      cu: 'INR',
      tn: `Advance payment for ${client.name}`,
    })
    return `upi://pay?${params.toString()}`
  }, [amount, client.name])

  useEffect(() => {
    QRCode.toDataURL(upiLink, { margin: 2, width: 240, color: { dark: '#111827', light: '#ffffff' } }).then(setQrSrc)
  }, [upiLink])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/30 p-4 backdrop-blur-sm">
      <section className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
        <h3 className="text-xl font-semibold tracking-normal">Pay advance</h3>
        <p className="mt-2 text-sm text-slate-500">Pay {formatInr(amount)} to {UPI_ID}.</p>
        {qrSrc && <img src={qrSrc} alt="UPI payment QR code" className="mx-auto mt-5 size-56 rounded-lg border border-slate-200 bg-white p-4" />}
        <a className="mt-4 flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" href={upiLink}>
          <ArrowUpRight size={17} />
          Open UPI app
        </a>
        <input className="erp-input mt-4 w-full" placeholder="UTR / payment reference optional" value={reference} onChange={(event) => setReference(event.target.value)} />
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold" onClick={onClose}>Not paid yet</button>
          <button className="rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => onPaid(reference)}>Successfully paid</button>
        </div>
      </section>
    </div>
  )
}

function downloadReceipt(client: Client) {
  const total = client.amount || 0
  const advance = Math.round(total * 0.5)
  const paid = client.advancePaid ? advance : 0
  const balance = Math.max(total - paid, 0)
  const doc = new jsPDF()
  doc.setFillColor(250, 250, 250)
  doc.rect(0, 0, 210, 297, 'F')
  doc.setTextColor(15, 23, 42)
  doc.setFontSize(10)
  doc.text('Kammanahalli, Bangalore, India', 138, 12)
  doc.setFontSize(28)
  doc.setTextColor(180, 180, 185)
  doc.text(`Invoice #${String(Date.now()).slice(-4)}`, 150, 36)
  doc.setFillColor(15, 23, 42)
  doc.rect(10, 15, 28, 28, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(16)
  doc.text('W', 20, 33)
  doc.setTextColor(15, 23, 42)
  doc.setFontSize(9)
  doc.text('WEBSTRA CO', 10, 64)
  doc.text('webstrashop@gmail.com', 10, 70)
  doc.text('Bangalore, Karnataka', 10, 76)
  doc.setTextColor(255, 0, 0)
  doc.text('Invoice Date', 10, 96)
  doc.text('Due Date', 105, 96)
  doc.setTextColor(15, 23, 42)
  doc.text(new Date().toLocaleDateString('en-IN'), 10, 103)
  doc.text(new Date(Date.now() + 30 * 86400000).toLocaleDateString('en-IN'), 105, 103)
  doc.setFillColor(255, 20, 20)
  doc.rect(10, 115, 190, 10, 'F')
  doc.setTextColor(255, 255, 255)
  doc.text('Description', 12, 122)
  doc.text('Quantity', 128, 122)
  doc.text('Unit Price', 152, 122)
  doc.text('Amount', 185, 122, { align: 'right' })
  doc.setTextColor(15, 23, 42)
  doc.text(client.project || 'Website Development Package', 12, 132)
  doc.text('1.00', 132, 132)
  doc.text(formatInr(total), 160, 132)
  doc.text(formatInr(total), 185, 132, { align: 'right' })
  doc.line(10, 137, 200, 137)
  doc.text('Total', 150, 146)
  doc.text(formatInr(total), 190, 146, { align: 'right' })
  doc.text(`Paid on ${new Date().toLocaleDateString('en-IN')}`, 138, 154)
  doc.text(formatInr(paid), 190, 154, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.text('Amount Due', 138, 164)
  doc.text(formatInr(balance), 190, 164, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.text(`Payment Communication: ${client.advanceReference || 'Pending verification'}`, 10, 154)
  doc.line(10, 282, 200, 282)
  doc.setTextColor(37, 99, 235)
  doc.text('www.webstra.co', 10, 288)
  doc.setTextColor(15, 23, 42)
  doc.text('| webstrashop@gmail.com', 34, 288)
  doc.text('Page 1 / 1', 180, 288)
  doc.save(`${client.name.replace(/[^a-z0-9]/gi, '-')}-receipt.pdf`)
}

function AiAssistant({ data }: { data: AppData }) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: 'hello', role: 'assistant', text: 'Hi. Ask me about clients, leads, meetings, requirements, or follow-ups.' },
  ])
  const [input, setInput] = useState('')
  const [thinking, setThinking] = useState(false)

  async function send() {
    const prompt = input.trim()
    if (!prompt) return
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', text: prompt }
    setMessages((current) => [...current, userMessage])
    setInput('')
    setThinking(true)
    try {
      const response = await fetch(aiEndpoint(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: scrubAiText(prompt), context: buildAiContext(data) }),
      })
      if (!response.ok) throw new Error(`AI returned ${response.status}`)
      const result = await response.json()
      setMessages((current) => [...current, { id: `ai-${Date.now()}`, role: 'assistant', text: result.answer || 'No answer returned.' }])
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'connection failed'
      setMessages((current) => [...current, { id: `ai-${Date.now()}`, role: 'assistant', text: `AI connection failed: ${detail}. The chat UI is ready.` }])
    } finally {
      setThinking(false)
    }
  }

  return (
    <section className="panel mx-auto flex max-w-4xl flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-slate-200 p-5">
        <div className="grid size-11 place-items-center rounded-lg bg-slate-950 text-white"><Bot size={21} /></div>
        <div>
          <h2 className="section-title">Webstra AI</h2>
          <p className="section-subtitle">Chat-style assistant for your ERP data.</p>
        </div>
      </div>
      <div className="max-h-[520px] min-h-[420px] space-y-4 overflow-auto bg-slate-50 p-5">
        {messages.map((message) => (
          <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[78%] rounded-lg px-4 py-3 text-sm leading-6 ${message.role === 'user' ? 'bg-slate-950 text-white' : 'border border-slate-200 bg-white text-slate-700'}`}>
              {message.text}
            </div>
          </div>
        ))}
        {thinking && <div className="text-sm font-medium text-slate-500">Webstra AI is typing...</div>}
      </div>
      <div className="flex gap-2 border-t border-slate-200 bg-white p-3">
        <input className="erp-input min-w-0 flex-1" placeholder="Type a message..." value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'Enter') send()
        }} />
        <button className="rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white" onClick={send}>Send</button>
      </div>
    </section>
  )
}

function QueueButton({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-slate-400" onClick={onClick}>
      <span className="text-sm font-semibold">{label}</span>
      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{value}</span>
    </button>
  )
}

function StatCard({ icon: Icon, label, value, note }: { icon: typeof Briefcase; label: string; value: string; note: string }) {
  return (
    <section className="panel p-5">
      <div className="grid size-10 place-items-center rounded-lg bg-slate-100 text-slate-700"><Icon size={18} /></div>
      <p className="mt-5 text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-normal">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{note}</p>
    </section>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-950">{value}</span>
    </div>
  )
}

export default App
