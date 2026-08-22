import type { Metadata } from 'next'
import LegalPage, { H2 } from '@/components/LegalPage'

export const metadata: Metadata = { title: "Privacy — where to ?" }

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated="August 2026">
      <p>
        where to ? is a private, invite-only map run by one person for a group of friends. It
        is not a business, it shows no ads, and none of your information is sold, shared or handed
        to anyone for marketing. This page describes exactly what the app stores, because the
        honest answer is short.
      </p>

      <H2>What we store</H2>
      <p>When you sign in with Google, we receive and keep three things: your name, your email
        address, and your Google profile picture. The email is used only to recognise you when you
        come back, and to check whether you are the site&apos;s administrator.</p>
      <p>Everything else is what you type in yourself:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>A display name and, if you upload one, a photo (resized to 256×256 in your own browser before it is sent)</li>
        <li>An optional emoji and an optional one-line status</li>
        <li>The map pin you drop, stored as latitude and longitude, plus whatever area name you type</li>
        <li>Plans you post — a title, a description, a date and an optional time — and your up or down votes</li>
      </ul>
      <p>
        There is no analytics, no tracking pixel, no advertising identifier, and no third-party
        script measuring what you do. The only cookie-equivalent is the login session that keeps
        you signed in.
      </p>

      <H2>Your pin is exact, and your community can see it</H2>
      <p>
        This is the most important thing on this page. The pin you drop is stored and shown at the
        exact spot you placed it, and every member of a community you belong to can see it, open a
        card with your details, and get driving directions to it. It is not blurred or
        approximated. Drop it on your gate rather than your bedroom if that suits you better, and
        do not drop one at all if you would rather not be found — the app works fine without one.
      </p>
      <p>
        Nobody outside your communities can see any of it. There is no public profile, no search,
        no directory, and no way to sign up: a community leader has to send you a personal invite
        link.
      </p>

      <H2>Who else sees anything</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <strong>Supabase</strong> hosts the database, the login system and the uploaded photos.
        </li>
        <li>
          <strong>Vercel</strong> hosts the website itself.
        </li>
        <li>
          <strong>CARTO</strong> serves the map images, drawn from{' '}
          <strong>OpenStreetMap</strong> data. Your browser fetches the tiles directly, so CARTO
          sees your IP address, as it would for any website with a map. Map data is ©{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer noopener"
            className="underline"
          >
            OpenStreetMap
          </a>{' '}
          contributors and the tiles are ©{' '}
          <a
            href="https://carto.com/attributions"
            target="_blank"
            rel="noreferrer noopener"
            className="underline"
          >
            CARTO
          </a>
          .
        </li>
        <li>
          <strong>Nominatim</strong> (also OpenStreetMap) handles the optional address search box.
          If you type in it, that text and your IP go to them. Dragging the pin instead sends nothing.
        </li>
        <li>
          <strong>Google</strong> confirms who you are at sign-in. Separately, tapping
          &ldquo;Directions&rdquo; hands you over to Google Maps, at which point you are on Google&apos;s
          site under Google&apos;s policies.
        </li>
      </ul>
      <p>No one else. Nothing is sold, and there are no data-sharing arrangements.</p>

      <H2>Deleting it</H2>
      <p>
        Open <strong>You</strong> and use &ldquo;Delete my profile&rdquo;. That removes your pin,
        your details and your membership of every community immediately. Plans you posted can be
        removed by you at any time from the board. If you want your login record erased as well,
        ask the administrator.
      </p>

      <H2>Children</H2>
      <p>This is not meant for anyone under 13, and no under-13 account should be invited.</p>

      <H2>Contact</H2>
      <p>
        Whoever invited you runs this instance and can answer questions, remove your pin, or delete
        your account on request.
      </p>
    </LegalPage>
  )
}
