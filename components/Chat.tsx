'use client'
import { useEffect, useRef, useState } from 'react'
import Overlay from './Overlay'
import { Avatar } from './AppShell'
import { supabase } from '@/lib/supabase/browser'
import type { CommunityMember, Message } from '@/lib/types'

const MAX_LEN = 500

/** "the table isn't there yet" vs a real failure — same distinction Notes makes. */
function tableMissing(message: string): boolean {
  return /messages/i.test(message) && /(does not exist|schema cache|relation)/i.test(message)
}

function chatTime(iso: string): string {
  const d = new Date(iso)
  const sameDay = d.toDateString() === new Date().toDateString()
  return sameDay
    ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

/**
 * One chat per community. As plain as a chat gets: a scrolling line of
 * messages and one box to add to it — no threads, no reactions, no read
 * receipts. New messages appear live for everyone with the sheet open, via
 * Supabase Realtime — the first thing in this app that streams rather than
 * loading once.
 *
 * Author name and avatar come from `members`, which the map page already has
 * loaded, rather than a second query per message or per realtime event.
 */
export default function Chat({
  communityId,
  meId,
  members,
  canModerate,
  onClose,
}: {
  communityId: string
  meId: string
  members: CommunityMember[]
  /** Leaders (and admins) may remove anyone's message, not just their own. */
  canModerate: boolean
  onClose: () => void
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(true)
  const [nodb, setNodb] = useState(false)
  const [body, setBody] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)

  const byId = new Map(members.map((m) => [m.user_id, m]))

  useEffect(() => {
    let alive = true
    // Undefined until the channel actually exists, so cleanup can tell "never
    // subscribed" (nothing to remove) apart from "subscribed, now tearing down".
    let channel: ReturnType<typeof supabase.channel> | undefined

    void (async () => {
      const { data, error } = await supabase
        .from('messages_with_author')
        .select('*')
        .eq('community_id', communityId)
        .order('created_at', { ascending: true })
        .limit(200)
      if (!alive) return
      if (error) {
        setLoading(false)
        if (tableMissing(error.message)) setNodb(true)
        // Realtime has nothing to subscribe to until the table (and its
        // publication membership) exist — stop here rather than retry
        // against a 404 forever.
        return
      }
      setMessages((data as Message[]) ?? [])
      setLoading(false)

      channel = supabase
        .channel(`messages:${communityId}`)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages', filter: `community_id=eq.${communityId}` },
          (payload) => {
            const row = payload.new as { id: string; author_id: string | null; body: string; created_at: string }
            const author = row.author_id ? byId.get(row.author_id) : undefined
            setMessages((prev) =>
              prev.some((m) => m.id === row.id)
                ? prev
                : [
                    ...prev,
                    {
                      id: row.id,
                      community_id: communityId,
                      author_id: row.author_id,
                      body: row.body,
                      created_at: row.created_at,
                      author_name: author?.display_name ?? null,
                      author_avatar: author?.avatar_url ?? null,
                    },
                  ]
            )
          }
        )
        .on(
          'postgres_changes',
          { event: 'DELETE', schema: 'public', table: 'messages', filter: `community_id=eq.${communityId}` },
          (payload) => {
            const row = payload.old as { id: string }
            setMessages((prev) => prev.filter((m) => m.id !== row.id))
          }
        )
        .subscribe()
    })()

    return () => {
      alive = false
      if (channel) void supabase.removeChannel(channel)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [communityId])

  // Stay pinned to the newest message, but only if the reader was already at
  // the bottom — someone scrolled up to read history shouldn't get yanked
  // down by an unrelated new arrival.
  useEffect(() => {
    if (stickToBottom.current) listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [messages])

  function onScroll() {
    const el = listRef.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48
  }

  async function send() {
    const text = body.trim().slice(0, MAX_LEN)
    if (!text || sending) return
    setSending(true)
    setBody('')
    const { error } = await supabase.from('messages').insert({ community_id: communityId, author_id: meId, body: text })
    setSending(false)
    if (error) {
      setBody(text) // failed — hand it back rather than losing it
      if (tableMissing(error.message)) setNodb(true)
      else setSendError(error.message)
    }
  }

  async function remove(id: string) {
    // Local first, not a wait-for-realtime-to-echo-it-back: the realtime
    // DELETE event is what lets everyone ELSE watching this chat see it go,
    // but the person who clicked remove shouldn't depend on that round trip
    // for their own screen to update.
    setMessages((prev) => prev.filter((m) => m.id !== id))
    const { error } = await supabase.from('messages').delete().eq('id', id)
    if (error) void refetch()
  }

  async function refetch() {
    const { data } = await supabase
      .from('messages_with_author')
      .select('*')
      .eq('community_id', communityId)
      .order('created_at', { ascending: true })
      .limit(200)
    if (data) setMessages(data as Message[])
  }

  return (
    <Overlay onClose={onClose} width="sm:max-w-md">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
        <h2 className="flex-1 font-semibold">the group chat</h2>
        <button onClick={onClose} aria-label="Close" className="rounded-full px-2 py-1 text-muted hover:bg-paper">
          ✕
        </button>
      </div>

      <div
        ref={listRef}
        onScroll={onScroll}
        className="flex h-[55dvh] flex-col gap-2 overflow-y-auto border-y border-line px-4 py-3 sm:h-96"
      >
        {loading ? (
          <p className="m-auto text-sm text-muted">loading…</p>
        ) : nodb ? (
          <p className="m-auto max-w-[80%] text-center text-sm text-muted">
            the chat isn&apos;t in the database yet — migration 008 needs to run first
          </p>
        ) : messages.length === 0 ? (
          <p className="m-auto text-center text-sm text-muted">
            nothing here yet — say something
          </p>
        ) : (
          messages.map((m) => {
            const mine = m.author_id === meId
            return (
              <div key={m.id} className="group flex items-start gap-2">
                <Avatar profile={{ display_name: m.author_name, avatar_url: m.author_avatar }} size={26} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xs font-medium">{mine ? 'you' : m.author_name ?? 'someone'}</span>
                    <span className="text-[10px] text-muted">{chatTime(m.created_at)}</span>
                    {mine || canModerate ? (
                      <button
                        onClick={() => void remove(m.id)}
                        className="ml-auto text-[10px] text-muted opacity-0 hover:text-down group-hover:opacity-100"
                      >
                        remove
                      </button>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm">{m.body}</p>
                </div>
              </div>
            )
          })
        )}
      </div>

      {sendError ? <p className="px-4 pt-2 text-xs text-down">{sendError}</p> : null}
      <div className="flex items-center gap-2 px-3 py-3">
        <input
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, MAX_LEN))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send()
          }}
          disabled={nodb}
          placeholder={nodb ? 'not set up yet' : 'say something…'}
          className="min-w-0 flex-1 rounded-full border border-line bg-paper px-3.5 py-2 text-sm outline-none focus:border-accent disabled:opacity-50"
        />
        <button
          onClick={() => void send()}
          disabled={!body.trim() || sending || nodb}
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          send
        </button>
      </div>
    </Overlay>
  )
}
