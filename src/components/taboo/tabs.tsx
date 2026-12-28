import { TabLinks } from '~/components/navigation-links/navigation-links'

const TABS = [
  { to: '/games/tabu', title: 'Salas', exact: true },
  { to: '/games/tabu/so-cartas', title: 'Só cartas', exact: false },
] as const

/** Switches between the rooms (a phone each) and just the cards (one phone). */
const TabooTabs = () => (
  <nav className="mb-sm">
    <TabLinks links={TABS} label="Tabu" />
  </nav>
)

export default TabooTabs
