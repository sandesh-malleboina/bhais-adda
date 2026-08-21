import { NextResponse } from 'next/server'
import { adminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

/**
 * Public preview of an invite link, so /join can say "Rahul is inviting you to
 * Bengaluru" before anyone signs in. Deliberately returns nothing else — no
 * member list, no counts, no ids. Tokens are 22 random characters, so there is
 * nothing to enumerate.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params

  let db
  try {
    db = adminClient()
  } catch {
    return NextResponse.json({ valid: false, reason: 'not_configured' }, { status: 200 })
  }

  const { data: invite } = await db
    .from('invites')
    .select('token, community_id, created_by, max_uses, uses, expires_at, revoked')
    .eq('token', token)
    .maybeSingle()

  if (!invite) return NextResponse.json({ valid: false, reason: 'invalid' })
  if (invite.revoked) return NextResponse.json({ valid: false, reason: 'revoked' })
  if (new Date(invite.expires_at) < new Date())
    return NextResponse.json({ valid: false, reason: 'expired' })
  if (invite.uses >= invite.max_uses)
    return NextResponse.json({ valid: false, reason: 'used_up' })

  const [{ data: community }, { data: inviter }] = await Promise.all([
    db.from('communities').select('name, slug').eq('id', invite.community_id).maybeSingle(),
    invite.created_by
      ? db.from('profiles').select('display_name').eq('id', invite.created_by).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  if (!community) return NextResponse.json({ valid: false, reason: 'invalid' })

  return NextResponse.json({
    valid: true,
    community: community.name,
    slug: community.slug,
    inviter: inviter?.display_name ?? null,
  })
}
