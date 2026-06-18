import { GoogleAuth, OAuth2Client } from 'google-auth-library'

const SCOPES = ['https://www.googleapis.com/auth/analytics.readonly']

function parsePrivateKey(value = '') {
  return value.replace(/\\n/g, '\n')
}

function rows(report) {
  return (report.rows || []).map((row) => ({
    dimensions: (row.dimensionValues || []).map((item) => item.value || ''),
    metrics: (row.metricValues || []).map((item) => Number(item.value || 0)),
  }))
}

async function runReport(client, propertyId, body) {
  const response = await client.request({
    url: `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`,
    method: 'POST',
    data: body,
  })
  return response.data
}

function analyticsClient() {
  const clientEmail = process.env.GA_CLIENT_EMAIL
  const privateKey = parsePrivateKey(process.env.GA_PRIVATE_KEY)
  const clientId = process.env.GA_OAUTH_CLIENT_ID
  const clientSecret = process.env.GA_OAUTH_CLIENT_SECRET
  const refreshToken = process.env.GA_OAUTH_REFRESH_TOKEN

  if (clientEmail && privateKey) {
    const auth = new GoogleAuth({
      credentials: { client_email: clientEmail, private_key: privateKey },
      scopes: SCOPES,
    })
    return { getClient: () => auth.getClient(), missing: [] }
  }

  if (clientId && clientSecret && refreshToken) {
    const client = new OAuth2Client(clientId, clientSecret)
    client.setCredentials({ refresh_token: refreshToken })
    return { getClient: async () => client, missing: [] }
  }

  return {
    getClient: null,
    missing: [
      !clientEmail && 'GA_CLIENT_EMAIL or GA_OAUTH_CLIENT_ID',
      !privateKey && 'GA_PRIVATE_KEY or GA_OAUTH_CLIENT_SECRET',
      !refreshToken && 'GA_OAUTH_REFRESH_TOKEN',
    ].filter(Boolean),
  }
}

export default async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*')
  response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')

  if (request.method === 'OPTIONS') {
    response.status(204).end()
    return
  }

  if (request.method !== 'GET') {
    response.status(405).json({ ok: false, error: 'Method not allowed' })
    return
  }

  const propertyId = process.env.GA_PROPERTY_ID || '540159741'
  const auth = analyticsClient()

  if (!auth.getClient) {
    response.status(200).json({
      ok: false,
      setupRequired: true,
      measurementId: 'G-VKS2FSDLN3',
      propertyId,
      missing: auth.missing,
    })
    return
  }

  try {
    const client = await auth.getClient()
    const dateRanges = [{ startDate: '30daysAgo', endDate: 'today' }]

    const [summary, sources, pages, countries, conversions] = await Promise.all([
      runReport(client, propertyId, {
        dateRanges,
        metrics: [{ name: 'totalUsers' }, { name: 'sessions' }, { name: 'conversions' }],
      }),
      runReport(client, propertyId, {
        dateRanges,
        dimensions: [{ name: 'sessionDefaultChannelGroup' }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }],
        orderBys: [{ metric: { metricName: 'sessions' }, desc: true }],
        limit: 8,
      }),
      runReport(client, propertyId, {
        dateRanges,
        dimensions: [{ name: 'pagePath' }],
        metrics: [{ name: 'screenPageViews' }, { name: 'totalUsers' }],
        orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }],
        limit: 8,
      }),
      runReport(client, propertyId, {
        dateRanges,
        dimensions: [{ name: 'country' }],
        metrics: [{ name: 'totalUsers' }, { name: 'sessions' }],
        orderBys: [{ metric: { metricName: 'totalUsers' }, desc: true }],
        limit: 8,
      }),
      runReport(client, propertyId, {
        dateRanges,
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'conversions' }, { name: 'eventCount' }],
        orderBys: [{ metric: { metricName: 'conversions' }, desc: true }],
        limit: 8,
      }),
    ])

    const summaryMetrics = rows(summary)[0]?.metrics || [0, 0, 0]
    response.status(200).json({
      ok: true,
      range: 'Last 30 days',
      summary: {
        users: summaryMetrics[0] || 0,
        sessions: summaryMetrics[1] || 0,
        conversions: summaryMetrics[2] || 0,
      },
      sources: rows(sources).map((row) => ({ source: row.dimensions[0] || '(not set)', sessions: row.metrics[0] || 0, users: row.metrics[1] || 0 })),
      pages: rows(pages).map((row) => ({ page: row.dimensions[0] || '/', views: row.metrics[0] || 0, users: row.metrics[1] || 0 })),
      countries: rows(countries).map((row) => ({ country: row.dimensions[0] || '(not set)', users: row.metrics[0] || 0, sessions: row.metrics[1] || 0 })),
      conversions: rows(conversions).map((row) => ({ event: row.dimensions[0] || '(not set)', conversions: row.metrics[0] || 0, events: row.metrics[1] || 0 })),
    })
  } catch (error) {
    const message = error.message || 'Google Analytics request failed'
    response.status(200).json({
      ok: false,
      error: message,
      tokenExpired: /invalid_grant/i.test(message),
      propertyId,
    })
  }
}
