const SPREADSHEET_ID = '1mhJah7EfRh6yyMGoXjQerjQjkF-HTycDY7dtXlsapNg'

const TABLES = {
  users: 'Users',
  clients: 'Clients',
  payments: 'Payments',
  notifications: 'Notifications',
}

const HEADERS = {
  users: ['id', 'email', 'name', 'role', 'clientId', 'passwordHash', 'active', 'lastLoginAt'],
  clients: ['id', 'brand', 'company', 'owner', 'email', 'project', 'billing', 'discount', 'advance', 'paid', 'status', 'health', 'dueDate', 'portalUrl', 'website', 'progress', 'sourceTabs'],
  payments: ['id', 'clientId', 'clientBrand', 'amount', 'reference', 'date', 'status'],
  notifications: ['id', 'title', 'body', 'role', 'clientId', 'read', 'createdAt'],
}

function doGet(e) {
  const action = e.parameter.action || 'export'
  if (action === 'portalState') return json({ ok: true, data: getPortalState() })
  if (action !== 'export') return json({ ok: false, error: 'Unknown action' })
  return json(exportScoped(e.parameter.token || ''))
}

function doPost(e) {
  const body = JSON.parse(e.postData.contents || '{}')
  const action = body.action
  const payload = body.payload || {}

  if (action === 'portalLogin') return json(portalLogin(payload.username, payload.password))
  if (action === 'savePortalState') return json(savePortalState(payload))
  if (['createClient', 'updateClient', 'createMeeting', 'createLead', 'updateLead', 'createAssetRequest', 'submitAssetRequest', 'submitAdvancePayment', 'verifyAdvance'].indexOf(action) >= 0) {
    return json(savePortalState(payload))
  }
  if (action === 'login') return json(login(payload.email, payload.password))

  const session = requireSession(payload.token || body.token || '')
  if (action === 'exportScoped') return json(exportScoped(payload.token || body.token || ''))
  if (action === 'upsertClient') return json(upsertClient(payload, session))
  if (action === 'recordPayment') return json(recordPayment(payload, session))
  if (action === 'listNotifications') return json({ ok: true, notifications: scopedNotifications(session) })
  if (action === 'markNotificationsRead') return json(markNotificationsRead(session))

  return json({ ok: false, error: 'Unknown action' })
}

function portalLogin(username, password) {
  if (String(username || '').trim() === 'admin@gmail.com' && String(password || '') === 'Admin123') {
    return { ok: true, session: { role: 'Admin', username: 'admin@gmail.com' } }
  }
  const state = getPortalState()
  const client = (state.clients || []).find(function(item) {
    return String(item.username || '') === String(username || '') && String(item.password || '') === String(password || '')
  })
  if (!client) return { ok: false, error: 'Invalid login credentials.' }
  return { ok: true, session: { role: 'Client', username: client.username, clientId: client.id } }
}

function getPortalState() {
  const sheet = ensureSheet('PortalState', ['key', 'json', 'updatedAt'])
  const values = sheet.getDataRange().getValues()
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === 'state' && values[i][1]) {
      try {
        return JSON.parse(values[i][1])
      } catch (err) {
        return defaultPortalState()
      }
    }
  }
  const initial = defaultPortalState()
  savePortalState(initial)
  return initial
}

function savePortalState(state) {
  const sheet = ensureSheet('PortalState', ['key', 'json', 'updatedAt'])
  const jsonText = JSON.stringify(state)
  const values = sheet.getDataRange().getValues()
  var targetRow = -1
  for (var i = 1; i < values.length; i++) {
    if (values[i][0] === 'state') targetRow = i + 1
  }
  if (targetRow > 0) sheet.getRange(targetRow, 1, 1, 3).setValues([['state', jsonText, new Date().toISOString()]])
  else sheet.appendRow(['state', jsonText, new Date().toISOString()])
  return { ok: true, data: state }
}

function defaultPortalState() {
  return {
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
        portalNote: 'Upload logo, brand references, and website copy.'
      }
    ],
    meetings: [
      {
        id: 'meeting-newell',
        clientName: 'Newell Interiors',
        phone: '9916266133',
        meetLink: 'https://meet.google.com/qhg-rmmr-tbq',
        website: 'https://newellinteriors.com',
        notes: 'Needs advance and requirement confirmation.',
        date: '2026-04-15'
      }
    ],
    leads: [
      {
        id: 'lead-newell',
        name: 'Newell Interiors',
        phone: '9916266133',
        website: 'https://newellinteriors.com',
        stage: 'Requirements',
        requirements: 'Premium website, portfolio sections, contact CTA, fast delivery.',
        clientId: 'newell'
      }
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
        fileName: ''
      }
    ]
  }
}

function login(email, password) {
  const cleanEmail = String(email || '').trim().toLowerCase()
  if (!cleanEmail || !password) return { ok: false, error: 'Email and password are required.' }
  ensureCoreSheets()

  const users = tableRows(TABLES.users)
  const user = users.find((item) => String(item.email || '').toLowerCase() === cleanEmail && String(item.active || 'TRUE').toUpperCase() !== 'FALSE')
  if (!user) return { ok: false, error: 'No active ERP user found for this email.' }

  const expected = String(user.passwordHash || '')
  if (expected !== hashPassword(password)) return { ok: false, error: 'Wrong password or client PIN.' }

  const session = {
    email: cleanEmail,
    name: user.name || cleanEmail,
    role: user.role || 'Client',
    clientId: user.clientId || '',
    token: signToken({
      email: cleanEmail,
      role: user.role || 'Client',
      clientId: user.clientId || '',
      exp: Date.now() + 1000 * 60 * 60 * 12,
    }),
  }

  upsertById(TABLES.users, HEADERS.users, { ...user, lastLoginAt: new Date().toISOString() }, 'email')
  return { ok: true, session, ...exportScoped(session.token) }
}

function exportScoped(token) {
  ensureCoreSheets()
  let session = null
  try {
    session = token ? requireSession(token) : null
  } catch (err) {
    session = null
  }

  const rawSheets = SpreadsheetApp.openById(SPREADSHEET_ID).getSheets().map((sheet) => readSheet(sheet))
  let clients = tableRows(TABLES.clients)
  if (!clients.length) clients = deriveClientsFromWebstra(rawSheets)
  const payments = tableRows(TABLES.payments)
  const notifications = session ? scopedNotifications(session) : tableRows(TABLES.notifications)

  if (session && session.role !== 'Admin') {
    clients = clients.filter((client) => String(client.id) === String(session.clientId))
  }

  const scopedPayments = session && session.role !== 'Admin'
    ? payments.filter((payment) => String(payment.clientId) === String(session.clientId))
    : payments

  return {
    ok: true,
    sheets: rawSheets.map((sheet) => ({ name: sheet.name, headers: sheet.headers, rowCount: sheet.rowCount })),
    clients,
    payments: scopedPayments,
    notifications,
  }
}

function upsertClient(client, session) {
  if (session.role !== 'Admin') return { ok: false, error: 'Only admins can update client records.' }
  ensureCoreSheets()
  upsertById(TABLES.clients, HEADERS.clients, client, 'id')
  addNotification({
    title: 'Client updated',
    body: `${client.brand || client.id} was updated in the ERP portal.`,
    role: 'Admin',
    clientId: '',
  })
  return { ok: true, client }
}

function recordPayment(payment, session) {
  ensureCoreSheets()
  if (session.role !== 'Admin' && String(payment.clientId) !== String(session.clientId)) {
    return { ok: false, error: 'You can only submit payment for your own client portal.' }
  }
  appendRow(TABLES.payments, HEADERS.payments, payment)
  addNotification({
    title: 'Payment proof submitted',
    body: `${payment.clientBrand} submitted ${formatInr(payment.amount)} with reference ${payment.reference}.`,
    role: 'Admin',
    clientId: '',
  })
  if (payment.clientId) {
    addNotification({
      title: 'Payment received for review',
      body: `Your payment proof for ${formatInr(payment.amount)} has been submitted to Webstra.`,
      role: 'Client',
      clientId: payment.clientId,
    })
  }
  return { ok: true, payment }
}

function deriveClientsFromWebstra(rawSheets) {
  const clients = {}
  const merge = (name, patch) => {
    const brand = String(name || '').trim()
    if (!brand) return
    const id = slug(brand)
    clients[id] = {
      id,
      brand,
      company: brand,
      owner: '',
      email: '',
      project: 'Website project',
      billing: 0,
      discount: 0,
      advance: 0,
      paid: 0,
      status: 'Lead',
      health: 'Yellow',
      dueDate: '',
      portalUrl: `webstra.co/client/${id}`,
      website: '',
      progress: '',
      sourceTabs: '',
      ...(clients[id] || {}),
      ...cleanPatch(patch),
    }
  }

  const debtors = rawSheets.find((sheet) => sheet.name === 'Debtors')?.raw || []
  debtors.forEach((row) => {
    const name = row[1]
    if (!name || String(name).toLowerCase() === 'current clients') return
    const paid = number(row[3])
    const outstanding = number(row[4])
    merge(name, {
      billing: paid + outstanding,
      paid,
      advance: paid,
      status: row[2] || 'In Progress',
      progress: row[2] || '',
      health: outstanding > 10000 ? 'Yellow' : 'Green',
      sourceTabs: 'Debtors',
    })
  })

  const webDetails = rawSheets.find((sheet) => sheet.name === 'Web Details')?.raw || []
  webDetails.slice(1).forEach((row) => {
    if (!row[1] || String(row[1]).toLowerCase() === 'business name') return
    merge(row[1], {
      owner: row[0] || '',
      company: row[1] || '',
      website: row[2] || '',
      portalUrl: row[2] || '',
      status: 'Website Details Stored',
      sourceTabs: 'Web Details',
    })
  })

  const profit = rawSheets.find((sheet) => sheet.name === 'Profit')?.raw || []
  profit.slice(2).forEach((row) => {
    if (!row[5]) return
    merge(row[5], {
      billing: number(row[6]),
      status: 'Billed',
      health: 'Green',
      sourceTabs: 'Profit',
    })
  })

  return Object.values(clients)
}

function ensureCoreSheets() {
  ensureSheet(TABLES.users, HEADERS.users)
  ensureSheet(TABLES.clients, HEADERS.clients)
  ensureSheet(TABLES.payments, HEADERS.payments)
  ensureSheet(TABLES.notifications, HEADERS.notifications)
}

function ensureSheet(name, headers) {
  const spreadsheet = SpreadsheetApp.openById(SPREADSHEET_ID)
  let sheet = spreadsheet.getSheetByName(name)
  if (!sheet) sheet = spreadsheet.insertSheet(name)
  if (!sheet.getLastRow()) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers])
    sheet.setFrozenRows(1)
  }
  return sheet
}

function tableRows(name) {
  const sheet = SpreadsheetApp.openById(SPREADSHEET_ID).getSheetByName(name)
  return sheet ? readSheet(sheet).rows : []
}

function readSheet(sheet) {
  const values = sheet.getDataRange().getValues()
  const headerRowIndex = values.findIndex((row) => row.some(Boolean))
  const headers = headerRowIndex >= 0 ? values[headerRowIndex].map((value, index) => String(value || `col_${index + 1}`).trim()) : []
  const rows = values.slice(headerRowIndex + 1).filter((row) => row.some(Boolean)).map((row, offset) => {
    const record = { row_number: headerRowIndex + offset + 2 }
    headers.forEach((header, index) => {
      record[header || `col_${index + 1}`] = row[index] || ''
    })
    return record
  })
  return { name: sheet.getName(), headers, rowCount: rows.length, rows, raw: values }
}

function upsertById(sheetName, headers, payload, idField) {
  const sheet = ensureSheet(sheetName, headers)
  const values = sheet.getDataRange().getValues()
  const existingHeaders = values[0].map(String)
  const idIndex = existingHeaders.indexOf(idField)
  const rowIndex = values.findIndex((row, index) => index > 0 && String(row[idIndex]).toLowerCase() === String(payload[idField]).toLowerCase())
  const row = existingHeaders.map((header) => Array.isArray(payload[header]) ? payload[header].join(', ') : payload[header] ?? '')
  if (rowIndex >= 1) sheet.getRange(rowIndex + 1, 1, 1, row.length).setValues([row])
  else sheet.appendRow(row)
}

function appendRow(sheetName, headers, payload) {
  const sheet = ensureSheet(sheetName, headers)
  const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String)
  sheet.appendRow(existingHeaders.map((header) => payload[header] ?? ''))
}

function scopedNotifications(session) {
  return tableRows(TABLES.notifications).filter((item) => {
    if (item.role !== session.role) return false
    if (session.role === 'Admin') return true
    return String(item.clientId || '') === String(session.clientId || '')
  })
}

function markNotificationsRead(session) {
  const sheet = ensureSheet(TABLES.notifications, HEADERS.notifications)
  const values = sheet.getDataRange().getValues()
  const headers = values[0].map(String)
  const roleIndex = headers.indexOf('role')
  const clientIndex = headers.indexOf('clientId')
  const readIndex = headers.indexOf('read')
  values.forEach((row, index) => {
    if (index === 0) return
    const sameRole = row[roleIndex] === session.role
    const sameClient = session.role === 'Admin' || String(row[clientIndex]) === String(session.clientId)
    if (sameRole && sameClient) sheet.getRange(index + 1, readIndex + 1).setValue(true)
  })
  return { ok: true }
}

function addNotification(input) {
  appendRow(TABLES.notifications, HEADERS.notifications, {
    id: `notif-${Date.now()}-${Math.round(Math.random() * 1000)}`,
    title: input.title,
    body: input.body,
    role: input.role,
    clientId: input.clientId || '',
    read: false,
    createdAt: new Date().toISOString(),
  })
  sendEmailNotification(input)
}

function sendEmailNotification(input) {
  try {
    const props = PropertiesService.getScriptProperties()
    const adminEmail = props.getProperty('WEBSTRA_ADMIN_EMAIL') || 'webstrashop@gmail.com'
    let to = input.role === 'Admin' ? adminEmail : ''
    if (input.role === 'Client' && input.clientId) {
      const client = tableRows(TABLES.clients).find((item) => String(item.id) === String(input.clientId))
      to = client && client.email ? client.email : ''
    }
    if (!to) return
    MailApp.sendEmail({
      to,
      subject: `[Webstra ERP] ${input.title}`,
      body: input.body,
      name: 'Webstra ERP',
    })
  } catch (err) {
    // Email is best-effort; in-app sheet notifications remain the source of truth.
  }
}

function requireSession(token) {
  const payload = verifyToken(token)
  if (!payload || payload.exp < Date.now()) throw new Error('Invalid or expired session.')
  return payload
}

function signToken(payload) {
  const encoded = Utilities.base64EncodeWebSafe(JSON.stringify(payload))
  const signature = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(encoded, secret()))
  return `${encoded}.${signature}`
}

function verifyToken(token) {
  const parts = String(token || '').split('.')
  if (parts.length !== 2) return null
  const expected = Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(parts[0], secret()))
  if (expected !== parts[1]) return null
  return JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString())
}

function secret() {
  const props = PropertiesService.getScriptProperties()
  let value = props.getProperty('WEBSTRA_ERP_SECRET')
  if (!value) {
    value = Utilities.getUuid()
    props.setProperty('WEBSTRA_ERP_SECRET', value)
  }
  return value
}

function hashPassword(password) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(password))
  return bytes.map((byte) => (`0${(byte < 0 ? byte + 256 : byte).toString(16)}`).slice(-2)).join('')
}

function cleanPatch(patch) {
  const clean = {}
  Object.keys(patch || {}).forEach((key) => {
    if (patch[key] !== '' && patch[key] !== 0 && patch[key] !== null && patch[key] !== undefined) clean[key] = patch[key]
  })
  return clean
}

function slug(value) {
  return String(value || 'record').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `record-${Date.now()}`
}

function number(value) {
  return Number(String(value || '').replace(/[^0-9.-]/g, '')) || 0
}

function formatInr(value) {
  return `Rs. ${Number(value || 0).toLocaleString('en-IN')}`
}

function json(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON)
}
