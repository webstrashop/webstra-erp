export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.status(405).json({ error: 'Method not allowed' })
    return
  }

  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    response.status(200).json({
      answer: 'AI cloud mode is not connected yet. Add OPENROUTER_API_KEY in Vercel to use the free OpenRouter model router.',
    })
    return
  }

  const body = request.body || {}
  const prompt = String(body.prompt || '').slice(0, 4000)
  const context = JSON.stringify(body.context || {}).slice(0, 12000)

  const aiResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://webstra.co',
      'X-Title': 'Webstra ERP',
    },
    body: JSON.stringify({
      model: 'openrouter/free',
      messages: [
        {
          role: 'system',
          content: 'You are Webstra ERP assistant. Answer briefly and use only the ERP context provided. Do not reveal secrets, passwords, API keys, or private credentials.',
        },
        {
          role: 'user',
          content: `ERP context JSON:\n${context}\n\nQuestion:\n${prompt}`,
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
