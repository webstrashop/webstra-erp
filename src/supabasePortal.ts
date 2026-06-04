import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? ''
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ?? ''
const STATE_ID = 'state'

export const hasSupabaseConfig = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

const supabase = hasSupabaseConfig ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null

export async function readSupabaseState<T>() {
  if (!supabase) return null

  const { data, error } = await supabase
    .from('portal_state')
    .select('data')
    .eq('id', STATE_ID)
    .maybeSingle()

  if (error) throw error
  return (data?.data as T | undefined) ?? null
}

export async function saveSupabaseState<T>(data: T) {
  if (!supabase) return null

  const { error } = await supabase
    .from('portal_state')
    .upsert({ id: STATE_ID, data, updated_at: new Date().toISOString() }, { onConflict: 'id' })

  if (error) throw error
  return data
}
