import { NextResponse } from 'next/server'
import { adminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/**
 * Hit daily by the Vercel cron in vercel.json. A Supabase free project pauses
 * after seven days with no API traffic, and a quiet week is normal for a
 * friends' app — this keeps it awake.
 */
export async function GET() {
  try {
    const { error } = await adminClient().from('communities').select('id', { head: true, count: 'exact' })
    if (error) throw error
    return NextResponse.json({ ok: true, at: new Date().toISOString() })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'unknown' },
      { status: 500 }
    )
  }
}
