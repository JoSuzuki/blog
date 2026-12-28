import { ClientOnly, createFileRoute } from '@tanstack/react-router'
import Footer from '~/components/footer/footer'
import Navbar from '~/components/navbar/navbar'
import SoloCards from '~/components/taboo/solo'
import TabooTabs from '~/components/taboo/tabs'

// Tabu around a single phone: just the cards, with no room and no login. What
// is left of the deck is in the reader's browser, so there is nothing to load.
export const Route = createFileRoute('/games/tabu/so-cartas')({
  head: () => ({ meta: [{ title: 'Tabu: só cartas | JoSuzuki' }] }),
  component: TabooCards,
})

function TabooCards() {
  return (
    <>
      {/* As in a room, the game needs the whole screen of a phone. */}
      <div className="max-tablet:hidden">
        <Navbar />
      </div>
      <main className="mx-auto w-full max-w-container pb-xl max-tablet:pb-[calc(5rem_+_env(safe-area-inset-bottom,0px))]">
        <h1 className="max-tablet:sr-only">Tabu</h1>
        <TabooTabs />
        <ClientOnly fallback={<div className="h-[70svh]" />}>
          <SoloCards />
        </ClientOnly>
        <Footer />
      </main>
    </>
  )
}
