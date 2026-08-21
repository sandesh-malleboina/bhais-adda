import type { Metadata } from 'next'
import LegalPage, { H2 } from '@/components/LegalPage'

export const metadata: Metadata = { title: "Terms — Bhai's Adda" }

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="August 2026">
      <p>
        Bhai&apos;s Adda is a free, private tool shared between friends. Nobody pays for it and
        nobody makes money from it. These terms are short because the arrangement is simple.
      </p>

      <H2>Getting in</H2>
      <p>
        There is no sign-up. A community leader sends you an invite link, and that link is the only
        way in. Invite links are meant for one person — please do not forward yours. A leader can
        cancel an unused link, and can remove a member from their community at any time.
      </p>

      <H2>What to put in, and what not to</H2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Post your own pin, not somebody else&apos;s home.</li>
        <li>Do not take a screenshot of the map and pass it outside the group. Everyone here shared their address on the understanding it stays in the group.</li>
        <li>Plans are text only. Keep them to actual plans.</li>
        <li>Nothing illegal, nothing designed to harass, and nothing you would not say to the person&apos;s face.</li>
      </ul>
      <p>
        You keep whatever you write. By posting it you are simply letting the other members of that
        community read it inside the app.
      </p>

      <H2>No promises</H2>
      <p>
        The app is provided as-is. It may break, lose data, or be switched off without notice, and
        nobody is liable if it does. Do not treat it as the only copy of anything that matters. It
        is also not a safety tool — it shows a home address you chose to share, nothing more, and
        it does not track anyone&apos;s live location.
      </p>

      <H2>Ending it</H2>
      <p>
        Leave any community from the <strong>You</strong> page, or delete your profile entirely and
        your pin disappears with it. The administrator may remove accounts that break these terms.
      </p>

      <H2>Privacy</H2>
      <p>
        What is stored and who can see it is set out on the{' '}
        <a href="/privacy" className="text-accent hover:underline">privacy page</a>. The short
        version: your pin is exact and everyone in your community can see it.
      </p>
    </LegalPage>
  )
}
