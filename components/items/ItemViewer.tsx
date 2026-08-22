'use client'
import Overlay from '../Overlay'
import { ItemBadge } from './ItemIcon'
import QrCanvas from '../QrCanvas'
import { itemMeta, journeyEmbedFor, journeyLinkFor, type PlanItem } from '@/lib/items'
import { spotifyEmbed, youtubeEmbedUrl, youtubeId } from '@/lib/geo'

/**
 * Opening an attached item. All of them open the same way — over everything,
 * background dimmed, one gesture to close — but what is inside differs:
 *
 *  - place plays the route from the viewer's own pin;
 *  - video and music play in an iframe, so the plan stays behind them;
 *  - the rest hand you off, and show the address and who added it before they do.
 *
 * That last part is deliberate. A bare URL you did not paste yourself is exactly
 * the thing people are right to be wary of, and one tap buys the difference
 * between trusting your friends and trusting a link.
 */
export default function ItemViewer({
  item,
  myPin,
  addedBy,
  canRemove,
  onRemove,
  onClose,
}: {
  item: PlanItem
  myPin: { lat: number; lng: number } | null
  addedBy?: string | null
  canRemove: boolean
  onRemove: () => void
  onClose: () => void
}) {
  const meta = itemMeta(item.kind)
  const title = item.kind === 'place' ? item.label || 'the place' : meta.label
  const ytId = item.kind === 'video' && item.url ? youtubeId(item.url) : null
  const spotify = item.kind === 'music' && item.url ? spotifyEmbed(item.url) : null

  return (
    <Overlay onClose={onClose} width={item.kind === 'place' || ytId || spotify ? 'sm:max-w-lg' : 'sm:max-w-md'}>
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
        <ItemBadge kind={item.kind} size={28} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
          {addedBy ? <span className="block text-xs text-muted">added by {addedBy}</span> : null}
        </span>
        <button onClick={onClose} aria-label="Close" className="rounded-full px-2 py-1 text-muted hover:bg-paper">
          ✕
        </button>
      </div>

      {/* place — the journey */}
      {item.kind === 'place' ? (
        <>
          <iframe
            src={journeyEmbedFor(item, myPin)}
            title={`Route to ${title}`}
            className="h-64 w-full border-y border-line bg-surface"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <div className="flex gap-2 p-4">
            <a
              href={journeyLinkFor(item)}
              target="_blank"
              rel="noreferrer noopener"
              className="flex-1 rounded-full bg-accent px-3 py-2.5 text-center text-sm font-medium text-white hover:opacity-90"
            >
              take me there
            </a>
            {item.lat !== undefined ? (
              <button
                onClick={() => void navigator.clipboard?.writeText(`${item.lat}, ${item.lng}`)}
                className="rounded-full border border-line px-3 py-2.5 text-sm text-muted hover:bg-paper hover:text-ink"
              >
                copy pin
              </button>
            ) : null}
          </div>
          {item.lat === undefined ? (
            <p className="px-4 pb-3 text-xs text-muted">
              This plan was made before places had pins, so the route is a map search for the name.
            </p>
          ) : null}
        </>
      ) : null}

      {/* video and music — play in place */}
      {ytId ? (
        <iframe
          src={youtubeEmbedUrl(ytId)}
          title="Video"
          className="aspect-video w-full border-y border-line bg-black"
          allow="accelerometer; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      ) : null}
      {spotify ? (
        /* Two separate fixes for the slab of white that was under the player.
           152: Spotify picks its own layout from the frame's proportions, and at a
           dialog's width it picks a compact one, so a 352px frame left 200px over.
           bg-surface: that leftover was white because an *iframe's own canvas* is
           white, not because Spotify painted it — its embed page is transparent.
           Giving the frame the sheet's own colour makes any slack invisible in both
           themes, and 152 is kept as the height that never clips the player. */
        <iframe
          src={spotify.src}
          title="Music"
          className="w-full border-y border-line bg-surface"
          style={{ height: 152 }}
          allow="encrypted-media"
        />
      ) : null}
      {(ytId || spotify) ? (
        <p className="px-4 py-3 text-xs text-muted">
          plays here — the plan stays behind it, nothing navigates away
        </p>
      ) : null}

      {/* the hand-offs */}
      {item.url && !ytId && !spotify && item.kind !== 'place' ? (
        <div className="px-4">
          {item.kind === 'pay' ? (
            <div className="mb-3 flex flex-col items-center gap-2 rounded-lg border border-line bg-paper p-3">
              <QrCanvas value={item.url} />
              <p className="text-xs text-muted">scan to pay, or use the button below</p>
            </div>
          ) : null}
          <p className="break-all rounded-lg border border-line bg-paper px-3 py-2.5 font-mono text-xs text-muted">
            {item.url}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            {item.kind === 'chat'
              ? 'This opens WhatsApp and joins you to the group. Anyone on this plan can use it.'
              : 'This opens in a new tab.'}
          </p>
          <div className="flex gap-2 py-4">
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
              className="flex-1 rounded-full bg-accent px-3 py-2.5 text-center text-sm font-medium text-white hover:opacity-90"
            >
              {item.kind === 'chat' ? 'open WhatsApp' : 'open the link'}
            </a>
            <button
              onClick={() => void navigator.clipboard?.writeText(item.url as string)}
              className="rounded-full border border-line px-3 py-2.5 text-sm text-muted hover:bg-paper hover:text-ink"
            >
              copy
            </button>
          </div>
        </div>
      ) : null}

      {canRemove ? (
        <div className="border-t border-line px-4 py-3 text-right">
          <button
            onClick={onRemove}
            className="rounded-full border border-down/40 px-3 py-1.5 text-xs font-medium text-down transition-colors hover:bg-down hover:text-white"
          >
            take this off the plan
          </button>
        </div>
      ) : null}
    </Overlay>
  )
}
