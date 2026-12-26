import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import appCss from '~/app.css?url'
import NotFound from '~/components/not-found/not-found'
import { RedactedProvider } from '~/components/redacted/redacted'
import { getSession } from '~/lib/auth/get-session'
import type { SessionState } from '~/lib/auth/get-session'

const meta = {
  title: 'JoSuzuki',
  description:
    'Software engineer, smash bros player. Currently doing cool things with code.',
}

// Runs before first paint. A full page load of the secret post without the
// reveal flag is sent to the 404 page, which remembers where to come back to.
const secretRedirectScript = `
(function(){
  const reveal = JSON.parse(localStorage.getItem('redacted'))
  if (location.pathname === "/posts/endings" && !reveal) {
    localStorage.setItem('secretRedirect', location.pathname);
    location.href = "/404"
  }
})()`

// Runs before first paint so the page never flashes in the wrong theme.
const themeScript = `
(function(){
  const savedTheme = localStorage.getItem('theme')
  if (savedTheme && savedTheme !== 'null') {
    document.documentElement.setAttribute('data-theme', savedTheme)
  } else if (window.matchMedia) {
    const osTheme = window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
    document.documentElement.setAttribute('data-theme', osTheme)
    localStorage.setItem('theme', osTheme)
  } else {
    document.documentElement.setAttribute('data-theme', 'dark')
    localStorage.setItem('theme', 'dark')
  }

  // The browser's bar takes the page's background (the tokens in app.css),
  // now and whenever the theme changes.
  const bar = document.createElement('meta')
  bar.name = 'theme-color'
  document.head.appendChild(bar)
  const backgrounds = { light: '#e9f1f7', dark: '#170440', secret: '#140005' }
  const paintBar = function () {
    const theme = document.documentElement.getAttribute('data-theme')
    bar.content = backgrounds[theme] || backgrounds.dark
  }
  paintBar()
  new MutationObserver(paintBar).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  })
})()`

export const Route = createRootRoute({
  // The session is resolved on the server during the page request (a cookie
  // unseal, plus one indexed query for a logged-in reader's role) and sent to
  // the client with the page, so the top bar renders the right button from
  // the first paint. Components read it with
  // useSession(). It runs once per document (client-side navigations keep
  // it) and again when login or logout reload the loaders.
  loader: async (): Promise<SessionState> => {
    try {
      return await getSession()
    } catch (error) {
      console.error('Reading the session failed:', error)
      return { user: null, role: null, googleClientId: '' }
    }
  },
  staleTime: Infinity,
  shouldReload: false,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      { name: 'robots', content: 'follow, index' },
      { name: 'description', content: meta.description },
      { property: 'og:site_name', content: meta.title },
      { property: 'og:description', content: meta.description },
      { property: 'og:title', content: meta.title },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:site', content: '@jo_suzuki' },
      { name: 'twitter:title', content: meta.title },
      { name: 'twitter:description', content: meta.description },
    ],
    links: [
      {
        rel: 'preload',
        href: '/fonts/Inter-roman.latin.var.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'preload',
        href: '/fonts/space-grotesk.latin.var.woff2',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous',
      },
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'alternate',
        type: 'application/rss+xml',
        title: 'RSS 2.0',
        href: '/feed.xml',
      },
      {
        rel: 'alternate',
        type: 'application/atom+xml',
        title: 'Atom 1.0',
        href: '/atom.xml',
      },
      {
        rel: 'alternate',
        type: 'application/feed+json',
        title: 'JSON Feed',
        href: '/feed.json',
      },
    ],
    scripts: [{ children: secretRedirectScript }, { children: themeScript }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // The theme script sets data-theme on <html> before React hydrates it.
    <html lang="pt" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <RedactedProvider>{children}</RedactedProvider>
        <Scripts />
      </body>
    </html>
  )
}
