import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { jsPDF } from 'jspdf'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  Briefcase,
  CalendarClock,
  Check,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Command,
  CreditCard,
  Download,
  FileSignature,
  FolderLock,
  Gauge,
  LayoutDashboard,
  MessageSquareText,
  MoreHorizontal,
  PanelLeft,
  ReceiptText,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  Users,
  Wallet,
} from 'lucide-react'
import './index.css'

const UPI_ID = 'gatikgoyal23-1@oksbi'
const CONTRACT_URL = '/contracts/webstra-client-contract.pdf'
const SHEETS_ENDPOINT_KEY = 'webstra-sheets-endpoint'
const CLIENTS_KEY = 'webstra-erp-clients'
const PAYMENTS_KEY = 'webstra-erp-payments'
const LEADS_KEY = 'webstra-erp-leads'
const MEETINGS_KEY = 'webstra-erp-meetings'
const DEFAULT_ENDPOINT = import.meta.env.VITE_WEBSTRA_SHEETS_ENDPOINT ?? ''

type Health = 'Green' | 'Yellow' | 'Red'
type PaymentStatus = 'Pending' | 'Submitted' | 'Verified'

type Client = {
  id: string
  brand: string
  company: string
  owner: string
  email: string
  project: string
  billing: number
  discount: number
  advance: number
  paid: number
  status: string
  health: Health
  dueDate: string
  portalUrl: string
  website?: string
  progress?: string
  sourceTabs?: string[]
}

type Payment = {
  id: string
  clientId: string
  clientBrand: string
  amount: number
  reference: string
  date: string
  status: PaymentStatus
}

type Lead = {
  id: string
  assignedTo: string
  business: string
  sector: string
  phone: string
  interested: string
  platform: string
  updates: string
  videoCall: string
  converted: string
  place: string
  caller: string
}

type Meeting = {
  id: string
  assignedTo: string
  date: string
  time: string
  name: string
  link: string
  phone: string
  platform: string
  website: string
  notes: string
}

type UserSession = {
  email: string
  name: string
  role: 'Admin' | 'Client'
  clientId?: string
  token?: string
}

type NotificationItem = {
  id: string
  title: string
  body: string
  role: 'Admin' | 'Client'
  clientId?: string
  read: boolean
  createdAt: string
}

type SheetSummary = {
  name: string
  headers: string[]
  rowCount: number
}

type SheetExport = {
  name: string
  headers?: string[]
  rowCount?: number
  rows?: Record<string, unknown>[]
}

type SheetsExportResponse = {
  sheets?: SheetExport[]
  clients?: Record<string, unknown>[]
  Clients?: Record<string, unknown>[]
  payments?: Payment[]
  notifications?: NotificationItem[]
  sheetData?: {
    Clients?: Record<string, unknown>[]
  }
}

type SyncState = {
  endpoint: string
  connected: boolean
  status: string
  sheets: SheetSummary[]
}

const navItems = [
  { label: 'Dashboard', icon: LayoutDashboard },
  { label: 'Projects', icon: Briefcase },
  { label: 'Clients', icon: Users },
  { label: 'Finance', icon: Wallet },
  { label: 'Leads', icon: MessageSquareText },
  { label: 'Meetings', icon: CalendarClock },
  { label: 'AI Assistant', icon: Bot },
]

const fallbackClients: Client[] = [
  {
    id: 'newell-interiors',
    brand: 'Newell Interiors',
    company: 'Newell Studio LLP',
    owner: 'Aarav Mehta',
    email: 'aarav@newell.co',
    project: 'Premium website',
    billing: 120000,
    discount: 10000,
    advance: 55000,
    paid: 55000,
    status: 'Development',
    health: 'Green',
    dueDate: '2026-06-08',
    portalUrl: 'webstra.co/client/newell-interiors',
  },
  {
    id: 'abc-interiors',
    brand: 'ABC Interiors',
    company: 'ABC Design House',
    owner: 'Priya Sharma',
    email: 'priya@abcinteriors.in',
    project: 'Portfolio website',
    billing: 86000,
    discount: 6000,
    advance: 40000,
    paid: 40000,
    status: 'Review',
    health: 'Yellow',
    dueDate: '2026-06-12',
    portalUrl: 'webstra.co/client/abc-interiors',
  },
  {
    id: 'svasa-architects',
    brand: 'Svasa Architects',
    company: 'Svasa Build Studio',
    owner: 'Rohan Iyer',
    email: 'rohan@svasa.co',
    project: 'Webflow rebuild',
    billing: 180000,
    discount: 0,
    advance: 90000,
    paid: 90000,
    status: 'Assets Received',
    health: 'Green',
    dueDate: '2026-06-15',
    portalUrl: 'webstra.co/client/svasa-architects',
  },
]

const fallbackPayments: Payment[] = [
  { id: 'pay-1', clientId: 'newell-interiors', clientBrand: 'Newell Interiors', amount: 55000, reference: 'ADV-NEWELL', date: '2026-06-01', status: 'Verified' },
  { id: 'pay-2', clientId: 'abc-interiors', clientBrand: 'ABC Interiors', amount: 40000, reference: 'ADV-ABC', date: '2026-06-02', status: 'Verified' },
]

const timeline = ['Lead Received', 'Discovery', 'Assets Received', 'Design', 'Development', 'Review', 'Deployment', 'Completed']

const formatInr = (value: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0)

const makeId = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || `client-${Date.now()}`

const asNumber = (value: unknown) => {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return 0
  return Number(value.replace(/[^0-9.-]/g, '')) || 0
}

const normaliseKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')

function pick(row: Record<string, unknown>, keys: string[], fallback = '') {
  const normalised = Object.entries(row).reduce<Record<string, unknown>>((acc, [key, value]) => {
    acc[normaliseKey(key)] = value
    return acc
  }, {})
  const value = keys.map(normaliseKey).map((key) => normalised[key]).find((item) => item !== undefined && item !== '')
  return String(value ?? fallback)
}

function mapSheetRowsToClients(rows: Record<string, unknown>[]): Client[] {
  return rows.map((row, index) => {
    const brand = pick(row, ['brand', 'client', 'client name', 'business name', 'company'], `Client ${index + 1}`)
    const billing = asNumber(pick(row, ['billing', 'total amount', 'project value', 'amount', 'invoice amount']))
    const discount = asNumber(pick(row, ['discount']))
    const advance = asNumber(pick(row, ['advance', 'advance paid']))
    const paid = asNumber(pick(row, ['paid', 'paid amount', 'amount paid'], String(advance)))
    const status = pick(row, ['status', 'project status', 'stage'], 'Lead')
    return {
      id: pick(row, ['id', 'client id'], makeId(brand)),
      brand,
      company: pick(row, ['company', 'legal name'], brand),
      owner: pick(row, ['owner', 'contact', 'client contact', 'name'], 'Primary contact'),
      email: pick(row, ['email', 'mail'], ''),
      project: pick(row, ['project', 'service', 'package'], 'Website project'),
      billing,
      discount,
      advance,
      paid,
      status,
      health: (pick(row, ['health'], status === 'Completed' ? 'Green' : 'Yellow') as Health) || 'Yellow',
      dueDate: pick(row, ['due date', 'duedate'], ''),
      portalUrl: pick(row, ['portal', 'portal url', 'client portal'], `webstra.co/client/${makeId(brand)}`),
    }
  })
}

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    return saved ? JSON.parse(saved) as T : fallback
  } catch {
    return fallback
  }
}

async function readSheets(endpoint: string, token = '') {
  const params = new URLSearchParams({ action: 'export' })
  if (token) params.set('token', token)
  const response = await fetch(`${endpoint}${endpoint.includes('?') ? '&' : '?'}${params.toString()}`, { method: 'GET' })
  if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`)
  return response.json()
}

async function writeSheets(endpoint: string, action: string, payload: unknown, token = '') {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, payload: { ...(typeof payload === 'object' && payload ? payload : { value: payload }), token }, token }),
  })
  if (!response.ok) throw new Error(`Google Sheets returned ${response.status}`)
  return response.json()
}

async function loginViaSheets(endpoint: string, email: string, password: string) {
  return writeSheets(endpoint, 'login', { email, password })
}

async function loadSnapshot() {
  const response = await fetch('/webstra-snapshot.json')
  if (!response.ok) throw new Error('Snapshot not available')
  return response.json()
}

function App() {
  const [activeNav, setActiveNav] = useState('Dashboard')
  const [termsOpen, setTermsOpen] = useState(false)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paidOpen, setPaidOpen] = useState(false)
  const [paymentProof, setPaymentProof] = useState('')
  const [clients, setClients] = useState<Client[]>(() => loadLocal(CLIENTS_KEY, fallbackClients))
  const [payments, setPayments] = useState<Payment[]>(() => loadLocal(PAYMENTS_KEY, fallbackPayments))
  const [leads, setLeads] = useState<Lead[]>(() => loadLocal(LEADS_KEY, []))
  const [meetings, setMeetings] = useState<Meeting[]>(() => loadLocal(MEETINGS_KEY, []))
  const [session, setSession] = useState<UserSession | null>(() => loadLocal<UserSession | null>('webstra-session', null))
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => loadLocal('webstra-notifications', []))
  const [selectedClientId, setSelectedClientId] = useState(() => clients[0]?.id ?? fallbackClients[0].id)
  const [sync, setSync] = useState<SyncState>(() => ({
    endpoint: localStorage.getItem(SHEETS_ENDPOINT_KEY) || DEFAULT_ENDPOINT,
    connected: false,
    status: DEFAULT_ENDPOINT ? 'Ready to sync' : 'Paste your Apps Script Web App URL to connect Google Sheets',
    sheets: [],
  }))

  const selectedClient = clients.find((client) => client.id === selectedClientId) ?? clients[0]
  const role = session?.role ?? 'Client'
  const finalAmount = selectedClient.billing - selectedClient.discount
  const balance = Math.max(finalAmount - selectedClient.paid, 0)
  const upiLink = useMemo(() => {
    const params = new URLSearchParams({
      pa: UPI_ID,
      pn: 'Webstra Co',
      am: String(balance),
      cu: 'INR',
      tn: `Balance payment for ${selectedClient.brand}`,
    })
    return `upi://pay?${params.toString()}`
  }, [balance, selectedClient.brand])
  const [qrSrc, setQrSrc] = useState('')

  useEffect(() => {
    localStorage.setItem(CLIENTS_KEY, JSON.stringify(clients))
  }, [clients])

  useEffect(() => {
    localStorage.setItem(PAYMENTS_KEY, JSON.stringify(payments))
  }, [payments])

  useEffect(() => {
    localStorage.setItem(LEADS_KEY, JSON.stringify(leads))
  }, [leads])

  useEffect(() => {
    localStorage.setItem(MEETINGS_KEY, JSON.stringify(meetings))
  }, [meetings])

  useEffect(() => {
    localStorage.setItem('webstra-session', JSON.stringify(session))
  }, [session])

  useEffect(() => {
    localStorage.setItem('webstra-notifications', JSON.stringify(notifications))
  }, [notifications])

  useEffect(() => {
    loadSnapshot()
      .then((snapshot) => {
        if (Array.isArray(snapshot.clients) && snapshot.clients.length) {
          setClients(snapshot.clients)
          if (Array.isArray(snapshot.leads)) setLeads(snapshot.leads)
          if (Array.isArray(snapshot.meetings)) setMeetings(snapshot.meetings)
          setSelectedClientId((current) => snapshot.clients.some((client: Client) => client.id === current) ? current : snapshot.clients[0].id)
          setSync((current) => ({
            ...current,
            connected: current.connected,
            sheets: snapshot.sheetSummaries ?? current.sheets,
            status: current.connected ? current.status : `Loaded real WEBSTRA snapshot: ${snapshot.clients.length} clients, ${snapshot.leads?.length ?? 0} leads, ${snapshot.meetings?.length ?? 0} meetings.`,
          }))
          setNotifications((current) => current.length ? current : [
            {
              id: 'snapshot-loaded',
              title: 'WEBSTRA data loaded',
              body: `${snapshot.clients.length} clients and ${snapshot.leads?.length ?? 0} leads were loaded from the real Google Sheet export.`,
              role: 'Admin',
              read: false,
              createdAt: new Date().toISOString(),
            },
          ])
        }
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    QRCode.toDataURL(upiLink, { margin: 2, width: 220, color: { dark: '#111827', light: '#ffffff' } }).then(setQrSrc)
  }, [upiLink])

  async function syncFromSheets(endpoint = sync.endpoint) {
    if (!endpoint) {
      setSync((current) => ({ ...current, status: 'Add the Apps Script Web App URL first.' }))
      return
    }
    setSync((current) => ({ ...current, status: 'Reading Webstra Google Sheet...' }))
    try {
      const data = await readSheets(endpoint, session?.token) as SheetsExportResponse
      const exportedSheets = data.sheets ?? []
      const sheets: SheetSummary[] = exportedSheets.map((sheet) => ({
        name: sheet.name,
        headers: sheet.headers ?? [],
        rowCount: sheet.rowCount ?? sheet.rows?.length ?? 0,
      }))
      const allRows = data.clients ?? data.Clients ?? data.sheetData?.Clients ?? exportedSheets.find((sheet) => /clients?|projects?/i.test(sheet.name))?.rows ?? []
      const nextClients = Array.isArray(allRows) && allRows.length ? mapSheetRowsToClients(allRows) : clients
      setClients(nextClients)
      if (Array.isArray(data.payments)) setPayments(data.payments)
      if (Array.isArray(data.notifications)) setNotifications(data.notifications)
      setSelectedClientId(nextClients[0]?.id ?? selectedClientId)
      setSync({ endpoint, connected: true, sheets, status: `Connected. Imported ${nextClients.length} clients from ${sheets.length || 'available'} sheet tabs.` })
      localStorage.setItem(SHEETS_ENDPOINT_KEY, endpoint)
    } catch (error) {
      setSync((current) => ({ ...current, connected: false, status: error instanceof Error ? error.message : 'Could not read Google Sheets.' }))
    }
  }

  async function saveClient(client: Client) {
    setClients((current) => current.map((item) => (item.id === client.id ? client : item)))
    if (!sync.endpoint) return
    try {
      await writeSheets(sync.endpoint, 'upsertClient', client, session?.token)
      setSync((current) => ({ ...current, connected: true, status: `Saved ${client.brand} to Google Sheets.` }))
    } catch (error) {
      setSync((current) => ({ ...current, connected: false, status: `Saved locally. Sheet update failed: ${error instanceof Error ? error.message : 'unknown error'}` }))
    }
  }

  async function recordPayment(reference: string) {
    const amount = balance
    const nextPayment: Payment = {
      id: `pay-${Date.now()}`,
      clientId: selectedClient.id,
      clientBrand: selectedClient.brand,
      amount,
      reference: reference || 'Manual UPI proof',
      date: new Date().toISOString().slice(0, 10),
      status: 'Submitted',
    }
    const nextClient = { ...selectedClient, paid: selectedClient.paid + amount, status: 'Payment Submitted', health: 'Green' as Health }
    setPayments((current) => [nextPayment, ...current])
    setNotifications((current) => [
      {
        id: `notif-${Date.now()}`,
        title: 'Payment proof submitted',
        body: `${selectedClient.brand} submitted ${formatInr(amount)} with reference ${nextPayment.reference}.`,
        role: 'Admin',
        read: false,
        createdAt: new Date().toISOString(),
      },
      ...current,
    ])
    await saveClient(nextClient)
    if (sync.endpoint) {
      try {
        await writeSheets(sync.endpoint, 'recordPayment', nextPayment, session?.token)
      } catch {
        setSync((current) => ({ ...current, status: 'Payment saved locally. Client row sync completed, payment log sync needs endpoint permissions checked.' }))
      }
    }
    downloadInvoice(nextClient, nextPayment)
  }

  async function handleLogin(email: string, password: string) {
    if (sync.endpoint) {
      const result = await loginViaSheets(sync.endpoint, email, password)
      if (!result.ok) throw new Error(result.error || 'Login failed')
      setSession(result.session)
      if (Array.isArray(result.clients) && result.clients.length) setClients(result.clients)
      if (Array.isArray(result.payments)) setPayments(result.payments)
      if (Array.isArray(result.notifications)) setNotifications(result.notifications)
      if (result.session?.clientId) setSelectedClientId(result.session.clientId)
      return
    }

    const admin = /admin|webstra/i.test(email)
    const matchingClient = clients.find((client) => client.email.toLowerCase() === email.toLowerCase()) ?? clients[0]
    setSession({
      email,
      name: admin ? 'Webstra Admin' : matchingClient.owner || matchingClient.brand,
      role: admin ? 'Admin' : 'Client',
      clientId: admin ? undefined : matchingClient.id,
    })
    if (!admin) setSelectedClientId(matchingClient.id)
  }

  if (!session) {
    return <LoginScreen onLogin={handleLogin} sync={sync} />
  }

  return (
    <main className="min-h-screen bg-[#f7f8fb] text-slate-950">
      <div className="mx-auto flex max-w-[1480px]">
        <aside className="sticky top-0 hidden h-screen w-72 border-r border-slate-200 bg-white/80 px-5 py-6 backdrop-blur-xl lg:block">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-lg bg-slate-950 text-white shadow-sm">
                <Command size={19} />
              </div>
              <div>
                <p className="text-sm font-semibold">Webstra Co</p>
                <p className="text-xs text-slate-500">Agency OS</p>
              </div>
            </div>
            <PanelLeft size={18} className="text-slate-400" />
          </div>

          <div className="mt-7 rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">Signed in</p>
            <p className="mt-1 truncate text-sm font-semibold">{session.name}</p>
            <p className="truncate text-xs text-slate-500">{session.email}</p>
            <span className="mt-3 inline-flex rounded-md bg-slate-950 px-2 py-1 text-xs font-semibold text-white">{session.role}</span>
          </div>

          {role === 'Admin' && <nav className="mt-7 space-y-1">
            {navItems.map(({ label, icon: Icon }) => (
              <button
                key={label}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${activeNav === label ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'}`}
                onClick={() => setActiveNav(label)}
              >
                <Icon size={18} />
                {label}
              </button>
            ))}
          </nav>}

          <div className="absolute bottom-6 left-5 right-5 rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck size={17} />
              Secure workspace
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">Google Sheets sync, invoice PDFs, role access, and payment logs.</p>
          </div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/75 px-5 py-4 backdrop-blur-xl lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-slate-500">
                  <Sparkles size={14} />
                  Working agency operating system
                </div>
                <h1 className="mt-1 text-2xl font-semibold tracking-normal text-slate-950 lg:text-3xl">
                  {role === 'Admin' ? activeNav : `${selectedClient.brand} Client Portal`}
                </h1>
              </div>
              <div className="flex items-center gap-2">
                {role === 'Admin' && <select className="hidden rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium outline-none md:block" value={selectedClientId} onChange={(event) => setSelectedClientId(event.target.value)}>
                  {clients.map((client) => <option key={client.id} value={client.id}>{client.brand}</option>)}
                </select>}
                <button className="icon-button" aria-label="Search"><Search size={18} /></button>
                <NotificationBell notifications={notifications.filter((item) => item.role === role && (!item.clientId || item.clientId === selectedClient.id))} onClear={() => setNotifications((current) => current.map((item) => item.role === role ? { ...item, read: true } : item))} />
                <button className="icon-button" aria-label="Theme"><Sun size={17} /></button>
                <button className="icon-button" aria-label="Sign out" onClick={() => setSession(null)}><PanelLeft size={17} /></button>
                {role === 'Admin' && <button className="hidden items-center gap-2 rounded-lg bg-slate-950 px-4 py-2.5 text-sm font-medium text-white shadow-sm sm:flex" onClick={() => syncFromSheets()}>
                  <RefreshCw size={17} />
                  Sync sheets
                </button>}
              </div>
            </div>
          </header>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${role}-${activeNav}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="p-5 lg:p-8"
            >
              {role === 'Client' ? (
                <ClientPortal
                  client={selectedClient}
                  qrSrc={qrSrc}
                  paidOpen={paidOpen}
                  paymentProof={paymentProof}
                  setPaymentOpen={setPaymentOpen}
                  setPaidOpen={setPaidOpen}
                  setPaymentProof={setPaymentProof}
                  upiLink={upiLink}
                  balance={balance}
                  onSubmitPayment={recordPayment}
                />
              ) : (
                <AdminView
                  activeNav={activeNav}
                  setActiveNav={setActiveNav}
                  setPaymentOpen={setPaymentOpen}
                  clients={clients}
                  payments={payments}
                  leads={leads}
                  meetings={meetings}
                  sync={sync}
                  setSync={setSync}
                  onSync={syncFromSheets}
                  onSaveClient={saveClient}
                  selectedClient={selectedClient}
                  onDownloadInvoice={(client) => downloadInvoice(client)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </section>
      </div>

      <TermsModal open={termsOpen} onClose={() => setTermsOpen(false)} />
      <PaymentModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        qrSrc={qrSrc}
        upiLink={upiLink}
        amount={balance}
        onPaid={() => {
          setPaymentOpen(false)
          setPaidOpen(true)
        }}
      />
    </main>
  )
}

function LoginScreen({ onLogin, sync }: { onLogin: (email: string, password: string) => Promise<void>; sync: SyncState }) {
  const [mode, setMode] = useState<'Sign in' | 'Sign up'>('Sign in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!agreed) return
    setBusy(true)
    setError('')
    try {
      await onLogin(email, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in')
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
            <h1 className="text-2xl font-semibold tracking-normal">{mode}</h1>
          </div>
        </div>

        <div className="mt-6 flex rounded-lg border border-slate-200 bg-slate-50 p-1">
          {(['Sign in', 'Sign up'] as const).map((item) => (
            <button key={item} className={`flex-1 rounded-md px-3 py-2 text-sm font-medium ${mode === item ? 'bg-white text-slate-950 shadow-sm' : 'text-slate-500'}`} onClick={() => setMode(item)}>
              {item}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-3">
          <input className="erp-input w-full" type="email" placeholder="Email" value={email} onChange={(event) => setEmail(event.target.value)} />
          <input className="erp-input w-full" type="password" placeholder="Password / client PIN" value={password} onChange={(event) => setPassword(event.target.value)} />
        </div>

        <label className="mt-5 flex gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-600">
          <input className="mt-1 size-4 shrink-0" type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} />
          <span>I have read and agreed to the Webstra client contract, payment terms, revision policy, asset handover requirements, and portal terms and conditions.</span>
        </label>

        {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{error}</p>}
        <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-slate-300" disabled={!agreed || !email || !password || busy} onClick={submit}>
          <ShieldCheck size={17} />
          {busy ? 'Checking...' : mode}
        </button>
        <p className="mt-4 text-xs leading-5 text-slate-500">
          {sync.endpoint ? 'Login will be checked with the Webstra Google Sheet auth table.' : 'Local test mode is active until the Apps Script URL is connected. Admin emails open admin mode; client emails open client mode.'}
        </p>
      </section>
    </main>
  )
}

function NotificationBell({ notifications, onClear }: { notifications: NotificationItem[]; onClear: () => void }) {
  const [open, setOpen] = useState(false)
  const unread = notifications.filter((item) => !item.read).length
  return (
    <div className="relative">
      <button className="icon-button relative" aria-label="Notifications" onClick={() => setOpen((value) => !value)}>
        <Bell size={18} />
        {unread > 0 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-red-600 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-3 w-80 rounded-lg border border-slate-200 bg-white p-3 shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <p className="text-sm font-semibold">Notifications</p>
            <button className="text-xs font-semibold text-slate-500" onClick={onClear}>Mark read</button>
          </div>
          <div className="mt-2 max-h-80 space-y-2 overflow-auto">
            {notifications.length ? notifications.slice(0, 8).map((item) => (
              <div key={item.id} className={`rounded-lg border p-3 ${item.read ? 'border-slate-100 bg-white' : 'border-blue-100 bg-blue-50'}`}>
                <p className="text-sm font-semibold">{item.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">{item.body}</p>
              </div>
            )) : <p className="p-3 text-sm text-slate-500">No notifications yet.</p>}
          </div>
        </div>
      )}
    </div>
  )
}

function AdminView({
  activeNav,
  setActiveNav,
  setPaymentOpen,
  clients,
  payments,
  leads,
  meetings,
  sync,
  setSync,
  onSync,
  onSaveClient,
  selectedClient,
  onDownloadInvoice,
}: {
  activeNav: string
  setActiveNav: (value: string) => void
  setPaymentOpen: (value: boolean) => void
  clients: Client[]
  payments: Payment[]
  leads: Lead[]
  meetings: Meeting[]
  sync: SyncState
  setSync: (value: SyncState | ((current: SyncState) => SyncState)) => void
  onSync: (endpoint?: string) => void
  onSaveClient: (client: Client) => void
  selectedClient: Client
  onDownloadInvoice: (client: Client) => void
}) {
  const totalValue = clients.reduce((sum, client) => sum + client.billing - client.discount, 0)
  const paidValue = clients.reduce((sum, client) => sum + client.paid, 0)
  const pendingValue = Math.max(totalValue - paidValue, 0)
  const activeProjects = clients.filter((client) => !/completed/i.test(client.status)).length
  const outstandingClients = clients
    .filter((client) => client.billing - client.discount - client.paid > 0)
    .sort((a, b) => (b.billing - b.discount - b.paid) - (a.billing - a.discount - a.paid))
  const stats = [
    { label: 'Total clients', value: String(clients.length), delta: `${activeProjects} active`, icon: Users },
    { label: 'Open leads', value: String(leads.filter((lead) => !/yes|converted/i.test(lead.converted)).length), delta: `${leads.length} total`, icon: MessageSquareText },
    { label: 'Revenue till date', value: formatInr(paidValue), delta: 'Paid', icon: CircleDollarSign },
    { label: 'Pending payments', value: formatInr(pendingValue), delta: `${clients.filter((client) => client.paid < client.billing - client.discount).length} dues`, icon: ReceiptText },
  ]

  if (activeNav === 'Projects') return <ProjectBoard clients={clients} />
  if (activeNav === 'Clients') return <ClientManagement clients={clients} setPaymentOpen={setPaymentOpen} onSaveClient={onSaveClient} onDownloadInvoice={onDownloadInvoice} />
  if (activeNav === 'Finance') return <FinanceSuite payments={payments} selectedClient={selectedClient} onDownloadInvoice={onDownloadInvoice} />
  if (activeNav === 'Leads') return <LeadsModule leads={leads} />
  if (activeNav === 'Meetings') return <MeetingsModule meetings={meetings} />
  if (activeNav === 'AI Assistant') return <AiAssistant clients={clients} payments={payments} />

  return (
    <div className="space-y-6">
      <SheetsSyncPanel sync={sync} setSync={setSync} onSync={onSync} />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, delta, icon: Icon }, index) => (
          <motion.div key={label} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.04 }} className="panel p-5">
            <div className="flex items-center justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-slate-100 text-slate-700"><Icon size={18} /></div>
              <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700">{delta}</span>
            </div>
            <p className="mt-5 text-sm text-slate-500">{label}</p>
            <p className="mt-1 text-3xl font-semibold tracking-normal">{value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="panel overflow-hidden">
          <div className="border-b border-slate-200 p-5">
            <h2 className="section-title">Outstanding clients</h2>
            <p className="section-subtitle">Real debtor/project balances from WEBSTRA. Start here every morning.</p>
          </div>
          <div className="divide-y divide-slate-200">
            {outstandingClients.slice(0, 7).map((client) => {
              const balance = client.billing - client.discount - client.paid
              return (
                <div key={client.id} className="grid gap-3 p-4 sm:grid-cols-[1fr_auto]">
                  <div>
                    <p className="font-semibold">{client.brand}</p>
                    <p className="text-sm text-slate-500">{client.progress || client.status || client.project}</p>
                  </div>
                  <div className="flex items-center gap-2 sm:justify-end">
                    <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">{formatInr(balance)} due</span>
                    <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold" onClick={() => onDownloadInvoice(client)}>Invoice</button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="panel overflow-hidden">
          <div className="border-b border-slate-200 p-5">
            <h2 className="section-title">Todayâ€™s work queue</h2>
            <p className="section-subtitle">Leads, calls, and payment follow-ups that actually need action.</p>
          </div>
          <div className="grid gap-3 p-5">
            <QueueButton label="Review client balances" value={`${outstandingClients.length} pending`} onClick={() => setActiveNav('Clients')} />
            <QueueButton label="Open lead list" value={`${leads.length} leads`} onClick={() => setActiveNav('Leads')} />
            <QueueButton label="Check GMeet follow-ups" value={`${meetings.length} meetings`} onClick={() => setActiveNav('Meetings')} />
            <QueueButton label="Record or verify payments" value={`${payments.length} records`} onClick={() => setActiveNav('Finance')} />
          </div>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <ModuleCard icon={ReceiptText} title="Invoice system" body="Download PDF invoices with billing, discount, advance paid, balance, payment reference, and Webstra branding." action="Generate invoice" onClick={() => onDownloadInvoice(selectedClient)} />
        <ModuleCard icon={FolderLock} title="Sheet-backed CRM" body="Clients, leads, meetings, payments, and notifications are organized around the WEBSTRA sheet." action="Open clients" onClick={() => setActiveNav('Clients')} />
        <ModuleCard icon={Bot} title="Webstra AI" body="Ask the assistant about dues, follow-ups, journal entries, and project status." action="Ask AI" onClick={() => setActiveNav('AI Assistant')} />
      </div>
    </div>
  )
}

function SheetsSyncPanel({ sync, setSync, onSync }: { sync: SyncState; setSync: (value: SyncState | ((current: SyncState) => SyncState)) => void; onSync: (endpoint?: string) => void }) {
  const [draft, setDraft] = useState(sync.endpoint)
  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="section-title">Webstra Google Sheet sync</h2>
          <p className="section-subtitle">{sync.status}</p>
        </div>
        <span className={`health ${sync.connected ? 'green' : 'yellow'}`}>{sync.connected ? 'Connected' : 'Setup needed'}</span>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto]">
        <input className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-slate-950" placeholder="Paste Google Apps Script Web App URL" value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white" onClick={() => {
          setSync((current) => ({ ...current, endpoint: draft }))
          localStorage.setItem(SHEETS_ENDPOINT_KEY, draft)
          onSync(draft)
        }}>
          <RefreshCw size={17} />
          Analyze sheets
        </button>
      </div>
      {!!sync.sheets.length && (
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {sync.sheets.map((sheet) => (
            <div key={sheet.name} className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <p className="font-semibold">{sheet.name}</p>
              <p className="mt-1 text-sm text-slate-500">{sheet.rowCount} rows</p>
              <p className="mt-3 truncate text-xs text-slate-500">{sheet.headers.join(', ')}</p>
            </div>
          ))}
        </div>
      )}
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

function ClientPortal({
  client,
  qrSrc,
  paidOpen,
  paymentProof,
  setPaymentOpen,
  setPaidOpen,
  setPaymentProof,
  upiLink,
  balance,
  onSubmitPayment,
}: {
  client: Client
  qrSrc: string
  paidOpen: boolean
  paymentProof: string
  setPaymentOpen: (value: boolean) => void
  setPaidOpen: (value: boolean) => void
  setPaymentProof: (value: string) => void
  upiLink: string
  balance: number
  onSubmitPayment: (reference: string) => void
}) {
  const currentStep = Math.max(timeline.findIndex((step) => step.toLowerCase() === client.status.toLowerCase()), 0)
  const finalAmount = client.billing - client.discount
  return (
    <div className="space-y-6">
      <section className="panel overflow-hidden">
        <div className="grid gap-0 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="p-6 lg:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-500">{client.portalUrl}</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-normal">{client.brand} {client.project}</h2>
              </div>
              <span className="rounded-md bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700">{client.status}</span>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-4">
              {timeline.map((step, index) => (
                <div key={step} className="relative">
                  <div className={`grid size-9 place-items-center rounded-full border ${index <= currentStep ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 bg-white text-slate-400'}`}>
                    {index <= currentStep ? <Check size={16} /> : index + 1}
                  </div>
                  <p className="mt-2 text-sm font-medium">{step}</p>
                  <p className="text-xs text-slate-500">{index <= currentStep ? 'Completed' : 'Upcoming'}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 bg-slate-50 p-6 lg:border-l lg:border-t-0">
            <p className="text-sm font-semibold">Project finance</p>
            <div className="mt-4 space-y-3 text-sm">
              <Row label="Invoice number" value={`WBC-${new Date().getFullYear()}-${client.id.slice(0, 4).toUpperCase()}`} />
              <Row label="Total amount" value={formatInr(finalAmount)} />
              <Row label="Advance paid" value={formatInr(client.advance)} />
              <Row label="Total paid" value={formatInr(client.paid)} />
              <Row label="Balance due" value={formatInr(balance)} />
            </div>
            <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => setPaymentOpen(true)} disabled={balance <= 0}>
              <CreditCard size={17} />
              {balance <= 0 ? 'Paid in full' : 'Continue to payment'}
            </button>
            <button className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" onClick={() => downloadInvoice(client)}>
              <Download size={17} />
              Download invoice PDF
            </button>
            <a className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800" href={CONTRACT_URL} download>
              <FileSignature size={17} />
              Download contract PDF
            </a>
          </div>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="panel p-5 xl:col-span-2">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="section-title">Asset vault</h2>
              <p className="section-subtitle">Logos, images, content, videos, documents, and brand guidelines.</p>
            </div>
            <button className="icon-button" aria-label="Upload"><Upload size={18} /></button>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {['Logos', 'Images', 'Content', 'Videos', 'Guidelines'].map((folder) => (
              <div key={folder} className="rounded-lg border border-slate-200 bg-white p-4">
                <FolderLock size={20} className="text-slate-500" />
                <p className="mt-4 font-medium">{folder}</p>
                <p className="text-xs text-slate-500">Secure uploads</p>
              </div>
            ))}
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="section-title">UPI payment</h2>
          <p className="section-subtitle">Primary UPI ID: {UPI_ID}</p>
          {qrSrc && <img src={qrSrc} alt="UPI QR code" className="mx-auto mt-5 size-44 rounded-lg border border-slate-200 bg-white p-3" />}
          <a className="mt-4 flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold" href={upiLink}>
            <ArrowUpRight size={17} />
            Pay via UPI
          </a>
        </section>
      </div>

      <AnimatePresence>
        {paidOpen && (
          <motion.div className="fixed inset-0 z-40 grid place-items-center bg-slate-950/20 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl" initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 12 }}>
              <h3 className="text-xl font-semibold tracking-normal">Submit payment proof</h3>
              <p className="mt-2 text-sm text-slate-500">After submission, the portal records the payment, updates the client balance, syncs to Google Sheets, and downloads the invoice PDF.</p>
              <input className="mt-5 w-full rounded-lg border border-slate-200 px-4 py-3 text-sm outline-none focus:border-slate-950" placeholder="UTR number or payment reference" value={paymentProof} onChange={(event) => setPaymentProof(event.target.value)} />
              <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-sm text-slate-500">Screenshot upload area</div>
              <div className="mt-5 flex gap-2">
                <button className="flex-1 rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold" onClick={() => setPaidOpen(false)}>Cancel</button>
                <button className="flex-1 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => {
                  setPaidOpen(false)
                  onSubmitPayment(paymentProof)
                  setPaymentProof('')
                }}>Submit & invoice</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function PaymentModal({ open, onClose, qrSrc, upiLink, amount, onPaid }: { open: boolean; onClose: () => void; qrSrc: string; upiLink: string; amount: number; onPaid: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl" initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 12 }}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-500">Manual UPI payment</p>
                <h3 className="mt-1 text-2xl font-semibold tracking-normal">{formatInr(amount)}</h3>
              </div>
              <button className="icon-button" aria-label="Close payment" onClick={onClose}><MoreHorizontal size={18} /></button>
            </div>
            {qrSrc && <img src={qrSrc} alt="UPI QR code" className="mx-auto mt-6 size-56 rounded-lg border border-slate-200 bg-white p-4" />}
            <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">
              <Row label="Payee" value="Webstra Co" />
              <Row label="UPI ID" value={UPI_ID} />
              <Row label="Method" value="UPI QR or deep link" />
            </div>
            <a className="mt-5 flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" href={upiLink}>
              <ArrowUpRight size={17} />
              Pay via UPI app
            </a>
            <button className="mt-3 w-full rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold" onClick={onPaid}>I have paid</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function TermsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/25 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl" initial={{ scale: 0.97, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 12 }}>
            <div className="flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-lg bg-slate-950 text-white"><ClipboardCheck size={20} /></div>
              <div>
                <p className="text-sm font-semibold text-slate-500">Webstra Co portal terms</p>
                <h3 className="text-2xl font-semibold tracking-normal">Welcome to Webstra Co.</h3>
              </div>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {['Advance payments are non-refundable after work begins.', 'Delivery begins after payment.', 'Standard delivery within 48 hours.', 'Up to 3 revisions included.', 'Website hosted on Vercel.', 'Client must provide assets promptly.'].map((term) => (
                <div key={term} className="flex gap-3 rounded-lg border border-slate-200 p-4 text-sm">
                  <Check size={17} className="mt-0.5 shrink-0 text-emerald-600" />
                  <span>{term}</span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <a className="rounded-lg border border-slate-200 px-4 py-3 text-sm font-semibold" href={CONTRACT_URL} target="_blank">Read more</a>
              <button className="rounded-lg bg-slate-950 px-5 py-3 text-sm font-semibold text-white" onClick={onClose}>Accept & Continue</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function ProjectBoard({ clients }: { clients: Client[] }) {
  const columns = ['Lead', 'Proposal Sent', 'Advance Pending', 'In Progress', 'Review', 'Deployment', 'Completed']
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        <ModuleCard icon={CalendarClock} title="Project stages" body="Clients are grouped by the status written in the WEBSTRA sheet or ERP client record." action="Review board" />
        <ModuleCard icon={Gauge} title="Margin view" body="Use billed amount, paid amount, and outstanding balance to decide the next follow-up." action="Open finance" />
        <ModuleCard icon={Bell} title="Notifications" body="Payment submissions and client updates create admin notifications automatically." action="Open alerts" />
      </div>
      <section className="overflow-x-auto pb-2">
        <div className="grid min-w-[1180px] grid-cols-7 gap-4">
          {columns.map((title) => {
            const items = clients.filter((client) => client.status.toLowerCase().includes(title.toLowerCase().split(' ')[0]))
            return (
              <div key={title} className="panel p-3">
                <div className="flex items-center justify-between px-1 py-2">
                  <p className="text-sm font-semibold">{title}</p>
                  <span className="text-xs text-slate-400">{items.length}</span>
                </div>
                <div className="mt-2 space-y-3">
                  {items.length ? items.map((client) => (
                    <motion.div key={`${title}-${client.id}`} whileHover={{ y: -2 }} className="rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                      <p className="text-sm font-medium">{client.brand}</p>
                      <p className="mt-2 text-xs text-slate-500">{formatInr(client.billing - client.discount)} · {client.progress || client.dueDate || 'No note'}</p>
                    </motion.div>
                  )) : <p className="rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400">No projects here</p>}
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function ClientManagement({ clients, setPaymentOpen, onSaveClient, onDownloadInvoice }: { clients: Client[]; setPaymentOpen: (value: boolean) => void; onSaveClient: (client: Client) => void; onDownloadInvoice: (client: Client) => void }) {
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState<Client | null>(null)
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">Client management</h2>
        <p className="section-subtitle">Edit clients here; saves are stored locally and pushed to Google Sheets when connected.</p>
      </div>
      {draft && (
        <div className="grid gap-3 border-b border-slate-200 bg-slate-50 p-5 md:grid-cols-4">
          <input className="erp-input" value={draft.brand} onChange={(event) => setDraft({ ...draft, brand: event.target.value })} placeholder="Brand" />
          <input className="erp-input" value={draft.owner} onChange={(event) => setDraft({ ...draft, owner: event.target.value })} placeholder="Owner" />
          <input className="erp-input" value={draft.project} onChange={(event) => setDraft({ ...draft, project: event.target.value })} placeholder="Project" />
          <select className="erp-input" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
            {timeline.map((item) => <option key={item}>{item}</option>)}
          </select>
          <input className="erp-input" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} placeholder="Email" />
          <input className="erp-input" type="number" value={draft.billing} onChange={(event) => setDraft({ ...draft, billing: Number(event.target.value) })} placeholder="Billing" />
          <input className="erp-input" type="number" value={draft.discount} onChange={(event) => setDraft({ ...draft, discount: Number(event.target.value) })} placeholder="Discount" />
          <input className="erp-input" type="number" value={draft.paid} onChange={(event) => setDraft({ ...draft, paid: Number(event.target.value) })} placeholder="Paid" />
          <button className="flex items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white md:col-span-2" onClick={() => {
            onSaveClient(draft)
            setEditingId('')
            setDraft(null)
          }}>
            <Save size={17} />
            Save to portal and sheet
          </button>
          <button className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold md:col-span-2" onClick={() => {
            setEditingId('')
            setDraft(null)
          }}>Cancel</button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1020px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr>
              <th className="px-5 py-4">Client</th>
              <th className="px-5 py-4">Project</th>
              <th className="px-5 py-4">Final amount</th>
              <th className="px-5 py-4">Paid</th>
              <th className="px-5 py-4">Balance</th>
              <th className="px-5 py-4">Health</th>
              <th className="px-5 py-4"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {clients.map((client) => {
              const finalAmount = client.billing - client.discount
              return (
                <tr key={client.id} className="bg-white">
                  <td className="px-5 py-4">
                    <p className="font-semibold">{client.brand}</p>
                    <p className="text-slate-500">{client.owner} Â· {client.email}</p>
                  </td>
                  <td className="px-5 py-4">{client.project}</td>
                  <td className="px-5 py-4">{formatInr(finalAmount)}</td>
                  <td className="px-5 py-4">{formatInr(client.paid)}</td>
                  <td className="px-5 py-4">{formatInr(finalAmount - client.paid)}</td>
                  <td className="px-5 py-4"><span className={`health ${client.health.toLowerCase()}`}>{client.health}</span></td>
                  <td className="px-5 py-4">
                    <div className="flex gap-2">
                      <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold" onClick={() => {
                        setEditingId(client.id)
                        setDraft(client)
                      }}>{editingId === client.id ? 'Editing' : 'Edit'}</button>
                      <button className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold" onClick={() => onDownloadInvoice(client)}>PDF</button>
                      <button className="rounded-lg bg-slate-950 px-3 py-2 text-xs font-semibold text-white" onClick={() => setPaymentOpen(true)}>Collect</button>
                    </div>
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

function FinanceSuite({ payments, selectedClient, onDownloadInvoice }: { payments: Payment[]; selectedClient: Client; onDownloadInvoice: (client: Client) => void }) {
  const finalAmount = selectedClient.billing - selectedClient.discount
  return (
    <div className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
      <section className="panel p-5">
        <h2 className="section-title">Financial management</h2>
        <p className="section-subtitle">Ledger, receipts, invoices, payment history, and journal entries.</p>
        <div className="mt-5 space-y-3">
          {[
            `Client ${selectedClient.brand}`,
            `Total Value ${formatInr(finalAmount)}`,
            `Discount ${formatInr(selectedClient.discount)}`,
            `Advance Paid ${formatInr(selectedClient.advance)}`,
            `Total Paid ${formatInr(selectedClient.paid)}`,
            `Remaining ${formatInr(finalAmount - selectedClient.paid)}`,
            `Due Date ${selectedClient.dueDate || 'Not set'}`,
          ].map((item) => (
            <div key={item} className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
              <span className="text-sm font-medium">{item}</span>
              <ChevronRight size={16} className="text-slate-400" />
            </div>
          ))}
        </div>
        <button className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-950 px-4 py-3 text-sm font-semibold text-white" onClick={() => onDownloadInvoice(selectedClient)}>
          <Download size={17} />
          Download invoice PDF
        </button>
      </section>
      <section className="panel p-5">
        <h2 className="section-title">Payment history</h2>
        <p className="section-subtitle">Submitted and verified payments ready for Google Sheets logging.</p>
        <div className="mt-5 space-y-3">
          {payments.slice(0, 7).map((payment) => (
            <div key={payment.id} className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 p-4">
              <div>
                <p className="text-sm font-semibold">{payment.clientBrand}</p>
                <p className="text-xs text-slate-500">{payment.reference} Â· {payment.date}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold">{formatInr(payment.amount)}</p>
                <p className="text-xs text-slate-500">{payment.status}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

function LeadsModule({ leads }: { leads: Lead[] }) {
  const [query, setQuery] = useState('')
  const filtered = leads
    .filter((lead) => [lead.business, lead.sector, lead.phone, lead.assignedTo, lead.platform, lead.updates].join(' ').toLowerCase().includes(query.toLowerCase()))
    .slice(0, 80)
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5">
        <div>
          <h2 className="section-title">Cold call leads</h2>
          <p className="section-subtitle">{leads.length} WEBSTRA leads loaded. Search and follow up from here.</p>
        </div>
        <input className="erp-input w-full sm:w-80" placeholder="Search business, phone, caller..." value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1120px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-[0.14em] text-slate-500">
            <tr>
              <th className="px-5 py-4">Business</th>
              <th className="px-5 py-4">Sector</th>
              <th className="px-5 py-4">Phone</th>
              <th className="px-5 py-4">Assigned</th>
              <th className="px-5 py-4">Platform</th>
              <th className="px-5 py-4">Interest</th>
              <th className="px-5 py-4">Updates</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((lead) => (
              <tr key={lead.id} className="bg-white">
                <td className="px-5 py-4 font-semibold">{lead.business}</td>
                <td className="px-5 py-4">{lead.sector}</td>
                <td className="px-5 py-4">{lead.phone}</td>
                <td className="px-5 py-4">{lead.assignedTo || lead.caller}</td>
                <td className="px-5 py-4">{lead.platform || '-'}</td>
                <td className="px-5 py-4"><span className={`health ${/yes/i.test(lead.interested) ? 'green' : 'yellow'}`}>{lead.interested || 'Unknown'}</span></td>
                <td className="px-5 py-4 text-slate-600">{lead.updates || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MeetingsModule({ meetings }: { meetings: Meeting[] }) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-slate-200 p-5">
        <h2 className="section-title">GMeet follow-ups</h2>
        <p className="section-subtitle">Calls and meeting links from the WEBSTRA Gmeet tab.</p>
      </div>
      <div className="grid gap-4 p-5 lg:grid-cols-2">
        {meetings.map((meeting) => (
          <div key={meeting.id} className="rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold">{meeting.name}</p>
                <p className="text-sm text-slate-500">{meeting.date} Â· {meeting.time} Â· {meeting.assignedTo || 'Unassigned'}</p>
              </div>
              <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700">{meeting.platform || 'Call'}</span>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <Row label="Phone" value={meeting.phone || '-'} />
              <Row label="Website" value={meeting.website || '-'} />
              <p className="rounded-lg bg-slate-50 p-3 text-slate-600">{meeting.notes || 'No notes'}</p>
            </div>
            {meeting.link && <a className="mt-4 inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold" href={meeting.link} target="_blank">
              <ArrowUpRight size={16} />
              Open meeting
            </a>}
          </div>
        ))}
      </div>
    </section>
  )
}

function AiAssistant({ clients, payments }: { clients: Client[]; payments: Payment[] }) {
  const [answer, setAnswer] = useState('Ask a business question. This free mode answers from the ERP data already loaded in the browser.')
  const [customPrompt, setCustomPrompt] = useState('')
  const [thinking, setThinking] = useState(false)
  const pending = clients.filter((client) => client.paid < client.billing - client.discount)
  const prompts = [
    'How much revenue this month?',
    'Show pending payments.',
    'Which projects are delayed?',
    'Draft a payment follow-up.',
    'Create journal entry for latest payment.',
  ]
  async function runPrompt(prompt: string) {
    if (/revenue/i.test(prompt)) {
      setAnswer(`Recorded paid revenue is ${formatInr(clients.reduce((sum, client) => sum + client.paid, 0))}. There are ${payments.length} payment entries in the portal.`)
      return
    }
    if (/pending/i.test(prompt)) {
      setAnswer(pending.length ? pending.map((client) => `${client.brand}: ${formatInr(client.billing - client.discount - client.paid)} pending`).join('\n') : 'No pending payments in the current data.')
      return
    }
    if (/journal/i.test(prompt)) {
      const latest = payments[0]
      setAnswer(latest ? `Bank/UPI A/c Dr ${formatInr(latest.amount)}\n  To Client Advance / Revenue A/c ${formatInr(latest.amount)}\nNarration: Payment received from ${latest.clientBrand}, ref ${latest.reference}.` : 'No payment entry available yet.')
      return
    }
    if (/follow/i.test(prompt)) {
      const client = pending[0]
      setAnswer(client ? `Hi ${client.owner}, this is a gentle reminder that ${formatInr(client.billing - client.discount - client.paid)} is pending for ${client.project}. Once paid, your invoice PDF will be available in the portal.` : 'No pending client found for a follow-up.')
      return
    }
    setThinking(true)
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          context: {
            clients: clients.slice(0, 50).map(({ id, brand, owner, project, billing, paid, status, health }) => ({ id, brand, owner, project, billing, paid, status, health })),
            payments: payments.slice(0, 20),
          },
        }),
      })
      const data = await response.json()
      setAnswer(data.answer || 'No AI answer returned.')
    } catch {
      setAnswer('Cloud AI is not connected in local preview. On Vercel, add OPENROUTER_API_KEY to use the free OpenRouter model router.')
    } finally {
      setThinking(false)
    }
  }
  return (
    <section className="panel mx-auto max-w-4xl p-5">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-5">
        <div className="grid size-11 place-items-center rounded-lg bg-slate-950 text-white"><Bot size={21} /></div>
        <div>
          <h2 className="section-title">Webstra AI</h2>
          <p className="section-subtitle">ERP summaries work for free now; cloud AI can use OpenRouter free models when the API key is added on Vercel.</p>
        </div>
      </div>
      <div className="mt-6 space-y-3">
        {prompts.map((prompt) => (
          <button key={prompt} className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white p-4 text-left text-sm font-medium transition hover:border-slate-400" onClick={() => runPrompt(prompt)}>
            {prompt}
            <ArrowUpRight size={16} className="text-slate-400" />
          </button>
        ))}
      </div>
      <pre className="mt-5 min-h-36 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">{thinking ? 'Thinking...' : answer}</pre>
      <div className="mt-5 flex rounded-lg border border-slate-200 bg-slate-50 p-2">
        <input className="min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" placeholder="Ask Webstra AI..." value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} onKeyDown={(event) => {
          if (event.key === 'Enter') runPrompt(customPrompt)
        }} />
        <button className="rounded-md bg-slate-950 px-4 py-2 text-sm font-semibold text-white" onClick={() => runPrompt(customPrompt || 'Show pending payments.')}>Send</button>
      </div>
    </section>
  )
}

function ModuleCard({ icon: Icon, title, body, action, onClick }: { icon: typeof Activity; title: string; body: string; action: string; onClick?: () => void }) {
  return (
    <motion.section whileHover={{ y: -3 }} className="panel p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="grid size-10 place-items-center rounded-lg bg-slate-100 text-slate-700"><Icon size={18} /></div>
        <ArrowUpRight size={17} className="text-slate-400" />
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-normal">{title}</h3>
      <p className="mt-2 min-h-14 text-sm leading-6 text-slate-500">{body}</p>
      <button className="mt-4 text-sm font-semibold text-slate-950" onClick={onClick}>{action}</button>
    </motion.section>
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

function downloadInvoice(client: Client, payment?: Payment) {
  const finalAmount = client.billing - client.discount
  const paymentAmount = payment?.amount ?? client.paid
  const balance = Math.max(finalAmount - client.paid, 0)
  const invoiceNo = `WBC-${new Date().getFullYear()}-${client.id.slice(0, 4).toUpperCase()}-${String(Date.now()).slice(-4)}`
  const doc = new jsPDF()
  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, 210, 34, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(22)
  doc.text('Webstra Co', 16, 21)
  doc.setFontSize(10)
  doc.text('Payment Invoice', 162, 15)
  doc.text(invoiceNo, 162, 22)

  doc.setTextColor(15, 23, 42)
  doc.setFontSize(12)
  doc.text('Bill To', 16, 52)
  doc.setFontSize(10)
  doc.text(client.brand, 16, 60)
  doc.text(client.company, 16, 67)
  doc.text(client.owner, 16, 74)
  doc.text(client.email || 'No email on file', 16, 81)

  doc.text(`Invoice Date: ${new Date().toLocaleDateString('en-IN')}`, 140, 52)
  doc.text(`Project: ${client.project}`, 140, 60)
  doc.text(`Status: ${client.status}`, 140, 68)
  doc.text(`Reference: ${payment?.reference ?? 'Current ledger'}`, 140, 76)

  const rows = [
    ['Project value', client.billing],
    ['Discount', -client.discount],
    ['Final amount', finalAmount],
    ['Advance paid', client.advance],
    ['This payment / paid amount', paymentAmount],
    ['Total paid till date', client.paid],
    ['Balance after payment', balance],
  ] as const

  let y = 104
  doc.setFillColor(241, 245, 249)
  doc.rect(16, 92, 178, 10, 'F')
  doc.setFontSize(10)
  doc.text('Description', 22, 99)
  doc.text('Amount', 170, 99, { align: 'right' })
  rows.forEach(([label, value]) => {
    doc.text(label, 22, y + 9)
    doc.text(formatInr(value), 170, y + 9, { align: 'right' })
    doc.setDrawColor(226, 232, 240)
    doc.line(16, y + 13, 194, y + 13)
    y += 13
  })

  doc.setFillColor(236, 253, 245)
  doc.rect(16, y + 6, 178, 16, 'F')
  doc.setFontSize(12)
  doc.text(balance <= 0 ? 'Payment complete' : 'Balance pending', 22, y + 16)
  doc.text(formatInr(balance), 170, y + 16, { align: 'right' })

  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  doc.text('This is a system-generated invoice from Webstra ERP. Payment verification may be reviewed manually by admin.', 16, 276)
  doc.save(`${client.brand.replace(/[^a-z0-9]/gi, '-')}-invoice.pdf`)
}

export default App

