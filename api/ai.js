const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'phone',
  'email',
  'username',
  'meetLink',
  'fileName',
  'fileDataUrl',
  'adminFileName',
  'adminFileDataUrl',
  'responseText',
  'token',
  'apiKey',
  'secret',
])

const WEBSTRA_SERVICE_INFO = [
  'Webstra builds modern, dynamic websites tailored to the client brand.',
  'Website pricing is a one-time payment based on project scope. It is usually below Rs. 12,000, with an average website charge around Rs. 9,200.',
  'There are no hidden charges and no maintenance charges for the included website setup.',
  'A free CRM/Admin Panel is included so clients can update website content anytime without extra cost.',
  'Website updates are instant: changes made from the admin panel reflect live immediately.',
  'Google domain verification is included and is important for visibility and credibility.',
  'SEO optimization is included from the start to help the website rank better.',
  'Notification integration for custom enquiries is included.',
  'Everything above is included in the one-time website cost.',
  'The first website version will be ready within 24 hours after receiving the advance payment.',
].join('\n')

function sanitizeText(value) {
  return String(value || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]')
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[phone]')
    .replace(/https:\/\/meet\.google\.com\/[a-z0-9-]+/gi, '[meet-link]')
    .replace(/https:\/\/(?:drive|docs)\.google\.com\/\S+/gi, '[private-link]')
    .replace(/\b(password|api key|secret|token)\s*[:=]\s*\S+/gi, '$1: [redacted]')
}

function sanitizeContext(value) {
  if (Array.isArray(value)) return value.map(sanitizeContext)
  if (!value || typeof value !== 'object') return typeof value === 'string' ? sanitizeText(value) : value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !SENSITIVE_KEYS.has(key))
      .map(([key, item]) => [key, sanitizeContext(item)]),
  )
}

function isGreeting(prompt) {
  return /^(h+[eyi]*|hi+|hry|hello|hey|good morning|good afternoon|good evening|namaste|thanks|thank you)[\s!.]*$/i.test(prompt)
}

function serviceFallbackAnswer(prompt) {
  const text = prompt.toLowerCase()
  const asksPrice = /cost|price|charge|pricing|pay|payment|budget|amount/.test(text)
  const asksTimeline = /time|timeline|deliver|delivery|ready|24|first version|launch/.test(text)
  const asksCrm = /crm|admin panel|edit|update|change|content/.test(text)
  const asksSeo = /seo|rank|google|domain|verification|visibility/.test(text)
  const asksNotification = /notification|enquir|inquir|lead|form/.test(text)
  const asksMaintenance = /maintenance|hidden|monthly|recurring|renewal/.test(text)

  if (asksPrice) return 'Website pricing is a one-time cost based on the project scope. It is usually below Rs. 12,000, and the average website charge is around Rs. 9,200. The included setup has no hidden or maintenance charges.'
  if (asksTimeline) return 'After the advance is received, Webstra prepares the first website version within 24 hours.'
  if (asksCrm) return 'A free CRM/Admin Panel is included, so the client can update website content anytime. Those changes reflect live instantly.'
  if (asksSeo) return 'Webstra includes Google domain verification and SEO optimization from the start, so the website has a stronger base for visibility, credibility, and ranking.'
  if (asksNotification) return 'Notification integration for custom enquiries is included, so enquiries from the website can be routed to the client/admin workflow.'
  if (asksMaintenance) return 'For the included website setup, Webstra keeps it as a one-time payment with no hidden charges and no maintenance charges.'
  if (/website|service|include|package|feature/.test(text)) return 'Webstra builds modern, dynamic websites tailored to the client brand. The one-time cost includes the website, free CRM/Admin Panel, instant live updates, Google domain verification, SEO optimization, and enquiry notification integration.'
  return ''
}

function localAnswer(prompt, context) {
  const text = prompt.toLowerCase()
  const clients = Array.isArray(context.clients) ? context.clients : []
  const leads = Array.isArray(context.leads) ? context.leads : []
  const meetings = Array.isArray(context.meetings) ? context.meetings : []
  if (isGreeting(prompt)) return 'Hi. I am ready. Ask me about clients, leads, meetings, assets, accounts, project progress, or Webstra website services.'
  if (text.includes('client')) {
    const names = clients.slice(0, 5).map((client) => client.name).filter(Boolean).join(', ')
    return `There are ${clients.length} clients in the ERP${names ? `: ${names}` : ''}.`
  }
  if (text.includes('lead')) return `There are ${leads.length} leads. Open leads are ${leads.filter((lead) => !['Won', 'Lost'].includes(lead.stage)).length}.`
  if (text.includes('meeting')) return `There are ${meetings.length} meetings saved in the ERP.`
  if (text.includes('asset') || text.includes('upload') || text.includes('file')) {
    const requests = Array.isArray(context.assetRequests) ? context.assetRequests : []
    return `There are ${requests.length} asset requests in the ERP. Submitted assets: ${requests.filter((request) => request.status === 'Submitted').length}.`
  }
  if ((text.includes('payment') || text.includes('advance') || text.includes('account')) && !/website|service|price|cost|charge|package/.test(text)) {
    const paid = clients.filter((client) => client.advancePaid).length
    return `${paid} of ${clients.length} clients have advance marked paid.`
  }
  return ''
}

function messagesFor(prompt, context) {
  return [
    {
      role: 'system',
      content: `You are Webstra ERP assistant. Answer like a practical business chatbot, not like a fixed FAQ. Read the user's exact question and answer only that part. Do not dump every service detail unless the user asks what is included overall. Keep replies concise, natural, and customized to the question. For questions about specific clients, leads, meetings, assets, payments, accounts, or project progress, use only the sanitized ERP summary provided. For general business, AI, or website questions, answer normally without inventing ERP records.\n\nWebstra service information to use when clients ask about websites, pricing, delivery, included features, SEO, CRM/Admin Panel, notifications, domain verification, or advance payment:\n${WEBSTRA_SERVICE_INFO}`,
    },
    {
      role: 'user',
      content: `ERP summary JSON:\n${context}\n\nQuestion:\n${prompt}`,
    },
  ]
}

async function callOpenAiCompatible({ baseUrl, apiKey, model, messages, headers = {}, body = {} }) {
  if (!baseUrl || !apiKey || !model) {
    return { ok: false, status: 'missing-config' }
  }

  const aiResponse = await fetch(`${String(baseUrl).replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: JSON.stringify({ model, messages, ...body }),
  })

  if (!aiResponse.ok) {
    const text = await aiResponse.text().catch(() => '')
    return { ok: false, status: aiResponse.status, text }
  }

  const data = await aiResponse.json()
  return { ok: true, answer: data.choices?.[0]?.message?.content || '' }
}

async function tryGroq(messages) {
  const apiKey = process.env.GROQ_API_KEY
  if (!apiKey) return { ok: false, status: 'missing-key' }

  return callOpenAiCompatible({
    baseUrl: 'https://api.groq.com/openai/v1',
    apiKey,
    model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
    messages,
  })
}

async function tryQwen(messages) {
  const apiKey = process.env.DASHSCOPE_API_KEY || process.env.QWEN_API_KEY
  if (!apiKey) return { ok: false, status: 'missing-key' }

  return callOpenAiCompatible({
    baseUrl: process.env.QWEN_BASE_URL || 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
    apiKey,
    model: process.env.QWEN_MODEL || 'qwen-plus',
    messages,
  })
}

async function tryOpenRouter(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) return { ok: false, status: 'missing-key' }

  const models = [
    process.env.OPENROUTER_MODEL,
    'openai/gpt-oss-20b:free',
    'z-ai/glm-4.5-air:free',
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3-nano-30b-a3b:free',
    'liquid/lfm-2.5-1.2b-instruct:free',
    'qwen/qwen3-coder:free',
    'moonshotai/kimi-k2.6:free',
  ].filter(Boolean)

  let last = { ok: false, status: 'no-models' }
  for (const model of models) {
    last = await callOpenAiCompatible({
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey,
      model,
      messages,
      headers: {
        'HTTP-Referer': 'https://webstra-erp.vercel.app',
        'X-Title': 'Webstra ERP',
      },
    })
    if (last.ok && last.answer) return last
  }
  return last
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (request.method === 'OPTIONS') {
    response.status(204).end()
    return
  }

  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed' })
    return
  }

  const body = request.body || {}
  const prompt = sanitizeText(body.prompt).slice(0, 1000)
  const safeContext = isGreeting(prompt) ? {} : sanitizeContext(body.context || {})
  const local = localAnswer(prompt, safeContext)
  if (local) {
    response.status(200).json({ answer: local })
    return
  }

  const context = JSON.stringify(safeContext).slice(0, 6000)
  const messages = messagesFor(prompt, context)
  const preferred = String(process.env.AI_PROVIDER || 'auto').toLowerCase()
  const providers = preferred === 'groq'
    ? [tryGroq, tryQwen, tryOpenRouter]
    : preferred === 'qwen'
      ? [tryQwen, tryGroq, tryOpenRouter]
      : [tryGroq, tryQwen, tryOpenRouter]

  let lastError = 'unavailable'
  for (const provider of providers) {
    const result = await provider(messages)
    if (result.ok && result.answer) {
      response.status(200).json({ answer: result.answer })
      return
    }
    lastError = `${result.status || 'unknown'}`
  }

  const fallback = serviceFallbackAnswer(prompt)
  if (fallback) {
    response.status(200).json({ answer: fallback })
    return
  }

  response.status(200).json({
    answer: `The free AI model is temporarily busy, so I used the ERP fallback. Ask me about clients, leads, meetings, assets, accounts, or project progress. Last AI status: ${lastError || 'unavailable'}.`,
  })
}
