/**
 * Theme choice lives in one place because two very different consumers need it:
 * CSS (via a data-theme attribute on <html>) and Leaflet, which cannot read CSS
 * at all and has to be handed a different tile URL in JavaScript.
 */

export type ThemeChoice = 'auto' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'adda.theme'
/** Fired on window whenever the choice changes, so the map can swap tiles. */
export const THEME_EVENT = 'adda:themechange'

export function readChoice(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    /* private browsing */
  }
  return 'auto'
}

export function prefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function resolveTheme(choice: ThemeChoice = readChoice()): ResolvedTheme {
  if (choice !== 'auto') return choice
  return prefersDark() ? 'dark' : 'light'
}

/** The colour behind the phone's status bar. Kept in step with --color-paper. */
const BAR: Record<ResolvedTheme, string> = { light: '#d9600c', dark: '#171412' }

export function applyChoice(choice: ThemeChoice) {
  const root = document.documentElement
  if (choice === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', choice)

  try {
    if (choice === 'auto') window.localStorage.removeItem(THEME_KEY)
    else window.localStorage.setItem(THEME_KEY, choice)
  } catch {
    /* private browsing — the attribute still applies for this session */
  }

  // Next emits one theme-color meta per colour scheme; once the choice stops
  // following the OS those media queries are answering the wrong question.
  const resolved = resolveTheme(choice)
  document
    .querySelectorAll('meta[name="theme-color"]')
    .forEach((tag) => tag.setAttribute('content', BAR[resolved]))

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: resolved }))
}

/**
 * Calls back whenever the *resolved* theme changes — from the button, or from
 * the OS while the choice is still auto.
 */
export function onThemeChange(run: (theme: ResolvedTheme) => void): () => void {
  const fromButton = (e: Event) => run((e as CustomEvent<ResolvedTheme>).detail)
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const fromSystem = () => {
    if (readChoice() === 'auto') run(resolveTheme('auto'))
  }
  window.addEventListener(THEME_EVENT, fromButton)
  media.addEventListener('change', fromSystem)
  return () => {
    window.removeEventListener(THEME_EVENT, fromButton)
    media.removeEventListener('change', fromSystem)
  }
}
