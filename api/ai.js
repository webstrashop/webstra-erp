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
  return /^(hi|hii|hello|hey|good morning|good afternoon|good evening|namaste|thanks|thank you)[\s!.]*$/i.test(prompt)
}

function localAnswer(prompt, context) {
  const text = prompt.toLowerCase()
  const clients = Array.isArray(context.clients) ? context.clients : []
  const leads = Array.isArray(context.leads) ? context.leads : []
  const meetings = Array.isArray(context.meetings) ? context.meetings : []
  if (isGreeting(prompt)) return 'Hi. I am ready. Ask me about clients, leads, meetings, assets, accounts, or project progress.'
  if (text.includes('client')) return `There are ${clients.length} clients in the ERP.`
  if (text.includes('lead')) return `There are ${leads.length} leads. Open leads are ${leads.filter((lead) => !['Won', 'Lost'].includes(lead.stage)).length}.`
  if (text.includes('meeting')) return `There are ${meetings.length} meetings saved in the ERP.`
  return ''
}

export default async function handler(request, response) {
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

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    response.status(200).json({ answer: 'AI cloud mode is not connected yet.' })
    return
  }

  const context = JSON.stringify(safeContext).slice(0, 6000)
  const aiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://webstra.co',
      'X-Title': 'Webstra ERP',
    },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || 'openai/gpt-oss-20b:free',
      provider: { zdr: true },
      messages: [
        {
          role: 'system',
          content: 'You are Webstra ERP assistant. Answer briefly using only the sanitized ERP summary provided. If the user asks for information that is not present, say it is not available in the provided ERP summary.',
        },
        {
          role: 'user',
          content: `ERP summary JSON:\n${context}\n\nQuestion:\n${prompt}`,
        },
      ],
    }),
  })

  if (!aiResponse.ok) {
    response.status(200).json({ answer: `AI request failed: ${aiResponse.status}` })
    return
  }

  const data = await aiResponse.json()
  response.status(200).json({ answer: data.choices?.[0]?.message?.content || 'No AI answer returned.' })
}
