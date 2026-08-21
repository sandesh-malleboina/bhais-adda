import { NextResponse } from 'next/server'
import { adminClient, userFromRequest } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/**
 * The only privileged route in the app. Membership is never insertable from the
 * browser — RLS has no INSERT policy on memberships at all — so joining has to
 * come through here, where the invite is re-validated under a row lock inside
 * redeem_invite().
 */
export async function POST(req: Request) {
  const user = await userFromRequest(req)
  if (!user) return NextResponse.json({ ok: false, reason: 'not_signed_in' }, { status: 401 })

  let token: unknown
  try {
    token = (await req.json())?.token
  } catch {
    return NextResponse.json({ ok: false, reason: 'bad_request' }, { status: 400 })
  }
  if (typeof token !== 'string' || token.length < 8 || token.length > 64) {
    return NextResponse.json({ ok: false, reason: 'invalid' }, { status: 400 })
  }

  const { data, error } = await adminClient().rpc('redeem_invite', {
    p_token: token,
    p_user: user.id,
  })

  if (error) {
    return NextResponse.json({ ok: false, reason: 'server_error', detail: error.message }, { status: 500 })
  }

  return NextResponse.json(data, { status: data?.ok ? 200 : 400 })
}
