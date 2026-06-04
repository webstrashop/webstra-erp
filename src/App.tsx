import { useEffect, useState } from 'react'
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
  LogOut,
  MessageSquareText,
  Plus,
  Save,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react'
import './index.css'

const ENDPOINT = import.meta.env.VITE_WEBSTRA_SHEETS_ENDPOINT ?? ''
const STORAGE_KEY = 'webstra-focused-erp'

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
}

type Meeting = {
  id: string
  clientName: string
  phone: string
  meetLink: string
  website: string
  notes: string
  date: string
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
}

type AppData = {
  clients: Client[]
  meetings: Meeting[]
  leads: Lead[]
  assetRequests: AssetRequest[]
}

const seedData: AppData = {
  clients: [
    {
      id: 'newell',
      name: 'Newell Interiors',
      username: 'newell',
      password: 'newell123',
      phone: '9916266133',
      website: 'https://newellinteriors.com',
      project: 'Website build',
      status: 'Requirements',
      portalNote: 'Upload logo, brand references, and website copy.',
    },
  ],
  meetings: [
    {
      id: 'meeting-newell',
      clientName: 'Newell Interiors',
      phone: '9916266133',
      meetLink: 'https://meet.google.com/qhg-rmmr-tbq',
      website: 'https://newellinteriors.com',
      notes: 'Needs advance and requirement confirmation.',
      date: '2026-04-15',
    },
  ],
  leads: [
    {
      id: 'lead-newell',
      name: 'Newell Interiors',
      phone: '9916266133',
      website: 'https://newellinteriors.com',
      stage: 'Requirements',
      requirements: 'Premium website, portfolio sections, contact CTA, fast delivery.',
      clientId: 'newell',
    },
  ],
  assetRequests: [
    {
      id: 'asset-logo-newell',
      clientId: 'newell',
      kind: 'Logo',
      title: 'Upload logo',
      instructions: 'Please upload your final logo file or share a Drive link.',
      status: 'Requested',
      responseText: '',
      fileName: '',
    },
    {
      id: 'asset-ref-newell',
      clientId: 'newell',
      kind: 'Reference Website',
      title: 'Share reference websites',
      instructions: 'Add 2-3 website links whose design style you like.',
      status: 'Requested',
      responseText: '',
      fileName: '',
    },
  ],
}

const adminNav = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Clients', icon: Users },
  { label: 'Meetings', icon: CalendarClock },
  { label: 'Leads', icon: MessageSquareText },
  { label: 'Analytics', icon: BarChart3 },
  { label: 'AI Assistant', icon: Bot },
]

const leadStages: LeadStage[] = ['New', 'Contacted', 'Meeting Booked', 'Requirements', 'Proposal', 'Won', 'Lost']
const requestKinds: RequestKind[] = ['Logo', 'Reference Website', 'Content', 'Images', 'Other']

const slug = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `item-${Date.now()}`

function loadData(): AppData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : seedData
  } catch {
    return seedData
  }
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

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [data, setData] = useState<AppData>(() => loadData())
  const [active, setActive] = useState('Dashboard')

  useEffect(() => {
    readPortalState()
      .then((result) => {
        if (result?.ok && result.data?.clients?.length) setData(result.data)
      })
      .catch(() => null)
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  }, [data])

  async function saveData(next: AppData, action = 'savePortalState') {
    setData(next)
    await postToSheets(action, next).catch(() => null)
  }

  async function login(username: string, password: string) {
    if (username === 'admin@gmail.com' && password === 'Admin123') {
      setSession({ role: 'Admin', username })
      return
    }

    const client = data.clients.find((item) => item.username === username && item.password === password)
    if (client) {
      setSession({ role: 'Client', username, clientId: client.id })
      return
    }

    const result = await postToSheets('portalLogin', { username, password }).catch(() => null)
    if (result?.ok && result.session) setSession(result.session)
    else throw new Error('Invalid login credentials.')
  }

  if (!session) return <LoginScreen onLogin={login} />

  const client = session.role === 'Client' ? data.clients.find((item) => item.id === session.clientId) : undefined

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
              <p className="text-xs text-slate-500">{session.role} portal</p>
            </div>
          </div>

          {session.role === 'Admin' ? (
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
                  {session.role === 'Admin' ? active : `${client?.name ?? 'Client'} Portal`}
                </h1>
              </div>
              <span className="rounded-md bg-slate-950 px-3 py-1.5 text-sm font-semibold text-white">{session.username}</span>
            </div>
          </header>

          <motion.div key={`${session.role}-${active}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="p-5 lg:p-8">
            {session.role === 'Admin' ? (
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
  const pendingAssets = data.assetRequests.filter((item) => item.status !== 'Approved').length
  if (active === 'Clients') return <ClientsAdmin data={data} saveData={saveData} />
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
        <StatCard icon={FileUp} label="Asset requests" value={String(pendingAssets)} note="Waiting for clients" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_0.9fr]">
        <section className="panel p-5">
          <h2 className="section-title">What to do next</h2>
          <div className="mt-5 grid gap-3">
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

function ClientsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [draft, setDraft] = useState({ name: '', username: '', password: '', phone: '', website: '', project: 'Website project', portalNote: '' })
  const [requestDraft, setRequestDraft] = useState({ clientId: data.clients[0]?.id ?? '', kind: 'Logo' as RequestKind, title: '', instructions: '' })

  async function addClient() {
    const id = slug(draft.name || draft.username)
    const client: Client = { id, status: 'Created', ...draft }
    await saveData({ ...data, clients: [client, ...data.clients] }, 'createClient')
    setDraft({ name: '', username: '', password: '', phone: '', website: '', project: 'Website project', portalNote: '' })
  }

  async function addRequest() {
    const request: AssetRequest = { id: `asset-${Date.now()}`, status: 'Requested', responseText: '', fileName: '', ...requestDraft }
    await saveData({ ...data, assetRequests: [request, ...data.assetRequests] }, 'createAssetRequest')
    setRequestDraft({ clientId: requestDraft.clientId, kind: 'Logo', title: '', instructions: '' })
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
        <div className="mt-5 grid gap-3 md:grid-cols-4">
          <select className="erp-input" value={requestDraft.clientId} onChange={(event) => setRequestDraft({ ...requestDraft, clientId: event.target.value })}>
            {data.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          <select className="erp-input" value={requestDraft.kind} onChange={(event) => setRequestDraft({ ...requestDraft, kind: event.target.value as RequestKind })}>
            {requestKinds.map((kind) => <option key={kind}>{kind}</option>)}
          </select>
          <input className="erp-input" placeholder="Request title" value={requestDraft.title} onChange={(event) => setRequestDraft({ ...requestDraft, title: event.target.value })} />
          <input className="erp-input" placeholder="Instructions" value={requestDraft.instructions} onChange={(event) => setRequestDraft({ ...requestDraft, instructions: event.target.value })} />
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addRequest}>
          <FileUp size={17} />
          Send request
        </button>
      </section>

      <ClientTable clients={data.clients} />
    </div>
  )
}

function ClientTable({ clients }: { clients: Client[] }) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">Client portals</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr><th className="px-5 py-4">Client</th><th className="px-5 py-4">Login</th><th className="px-5 py-4">Phone</th><th className="px-5 py-4">Website</th><th className="px-5 py-4">Project</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {clients.map((client) => (
              <tr key={client.id} className="bg-white">
                <td className="px-5 py-4 font-semibold">{client.name}</td>
                <td className="px-5 py-4">{client.username}</td>
                <td className="px-5 py-4">{client.phone || '-'}</td>
                <td className="px-5 py-4">{client.website || '-'}</td>
                <td className="px-5 py-4">{client.project}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MeetingsAdmin({ data, saveData }: { data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  const [draft, setDraft] = useState({ clientName: '', phone: '', meetLink: '', website: '', notes: '', date: '' })
  async function addMeeting() {
    const meeting: Meeting = { id: `meeting-${Date.now()}`, ...draft }
    await saveData({ ...data, meetings: [meeting, ...data.meetings] }, 'createMeeting')
    setDraft({ clientName: '', phone: '', meetLink: '', website: '', notes: '', date: '' })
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
          <input className="erp-input" type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
          <input className="erp-input" placeholder="Notes" value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} />
        </div>
        <button className="mt-4 flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={addMeeting}>
          <Plus size={17} />
          Add meeting
        </button>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        {data.meetings.map((meeting) => <MeetingCard key={meeting.id} meeting={meeting} />)}
      </div>
    </div>
  )
}

function MeetingCard({ meeting }: { meeting: Meeting }) {
  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold">{meeting.clientName}</h3>
          <p className="mt-1 text-sm text-slate-500">{meeting.phone} · {meeting.date || 'No date'}</p>
        </div>
        {meeting.meetLink && <a className="grid size-10 place-items-center rounded-lg bg-slate-950 text-white" href={meeting.meetLink} target="_blank" aria-label="Open Google Meet"><ArrowUpRight size={18} /></a>}
      </div>
      <div className="mt-4 space-y-2 text-sm">
        <Row label="Website" value={meeting.website || '-'} />
        <p className="rounded-lg bg-slate-50 p-3 text-slate-600">{meeting.notes || 'No notes'}</p>
      </div>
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
    const client: Client = { id: clientId, name: draft.name, username: clientId, password: `${clientId}123`, phone: draft.phone, website: draft.website, project: 'Lead project', status: draft.stage, portalNote: 'Please upload requested resources.' }
    await saveData({ ...data, leads: [lead, ...data.leads], clients: clientExists ? data.clients : [client, ...data.clients] }, 'createLead')
    setSelectedId(lead.id)
    setDraft({ name: '', phone: '', website: '', stage: 'New', requirements: '' })
  }

  async function updateLead(patch: Partial<Lead>) {
    if (!selected) return
    const nextLead = { ...selected, ...patch }
    await saveData({ ...data, leads: data.leads.map((lead) => lead.id === nextLead.id ? nextLead : lead) }, 'updateLead')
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
          </div>}
        </div>
      </section>
    </div>
  )
}

function AnalyticsSetup() {
  return (
    <section className="panel mx-auto max-w-4xl p-5">
      <h2 className="section-title">Google Analytics integration</h2>
      <p className="section-subtitle">This is ready for setup once you share Google Analytics access details.</p>
      <div className="mt-5 grid gap-3">
        {[
          'GA4 Property ID for Webstra and each client website you want to track.',
          'Google Cloud service account JSON or OAuth client access that can read GA4 Data API.',
          'Confirmation of which metrics you want first: users, sessions, traffic source, pages, countries, conversions.',
          'Whether analytics should show only Webstra traffic or separate dashboards per client.',
        ].map((item) => (
          <div key={item} className="flex gap-3 rounded-lg border border-slate-200 p-4 text-sm">
            <Check size={17} className="mt-0.5 shrink-0 text-emerald-600" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function ClientPortal({ client, data, saveData }: { client?: Client; data: AppData; saveData: (data: AppData, action?: string) => Promise<void> }) {
  if (!client) return <section className="panel p-5">Client not found.</section>
  const requests = data.assetRequests.filter((request) => request.clientId === client.id)
  const meetings = data.meetings.filter((meeting) => meeting.clientName.toLowerCase() === client.name.toLowerCase())

  async function submitRequest(request: AssetRequest, responseText: string, fileName: string) {
    const updated = { ...request, responseText, fileName, status: 'Submitted' as const }
    await saveData({ ...data, assetRequests: data.assetRequests.map((item) => item.id === request.id ? updated : item) }, 'submitAssetRequest')
  }

  return (
    <div className="space-y-6">
      <section className="panel p-6">
        <p className="text-sm font-medium text-slate-500">{client.website || 'Client portal'}</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-normal">{client.name}</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">{client.portalNote || 'Your Webstra project resources and meetings will appear here.'}</p>
      </section>
      <div className="grid gap-6 xl:grid-cols-[1fr_0.8fr]">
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
    </div>
  )
}

function ClientRequestCard({ request, onSubmit }: { request: AssetRequest; onSubmit: (request: AssetRequest, responseText: string, fileName: string) => void }) {
  const [responseText, setResponseText] = useState(request.responseText)
  const [fileName, setFileName] = useState(request.fileName)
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
        <input className="erp-input" placeholder="Paste link / reference website / note" value={responseText} onChange={(event) => setResponseText(event.target.value)} />
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm font-semibold text-slate-600">
          <Upload size={17} />
          {fileName || 'Choose file placeholder'}
          <input className="hidden" type="file" onChange={(event) => setFileName(event.target.files?.[0]?.name ?? '')} />
        </label>
        <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => onSubmit(request, responseText, fileName)}>
          <Save size={17} />
          Submit resource
        </button>
      </div>
    </div>
  )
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
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, context: data }),
      })
      const result = await response.json()
      setMessages((current) => [...current, { id: `ai-${Date.now()}`, role: 'assistant', text: result.answer || 'No answer returned.' }])
    } catch {
      setMessages((current) => [...current, { id: `ai-${Date.now()}`, role: 'assistant', text: 'AI is not connected right now, but the chat UI is ready.' }])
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
