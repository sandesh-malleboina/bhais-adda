import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: "where to ?",
  description: 'A private map of where the bhais stay, and what we are planning next.',
  robots: { index: false, follow: false },
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: "where to ?",
  },
  icons: {
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#d9600c' },
    { media: '(prefers-color-scheme: dark)', color: '#171412' },
  ],
}

/**
 * Runs before the first paint, so a chosen theme is already on <html> by the
 * time anything renders. Without this the page paints in the OS theme and then
 * snaps to the chosen one — the classic dark-mode flash. Deliberately tiny and
 * dependency-free; it must not throw in private browsing.
 */
const themeScript = `(function(){try{var t=localStorage.getItem('adda.theme');\
if(t==='dark'||t==='light'){document.documentElement.setAttribute('data-theme',t)}}catch(e){}})()`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the script above sets data-theme on this very
    // element before React hydrates, so server and client markup differ by design.
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
