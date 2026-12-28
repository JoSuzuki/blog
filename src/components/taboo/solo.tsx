import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import Button from '~/components/button/button'
import type { PlayedOutcome } from '~/lib/taboo/game'
import type { CardFace } from '~/lib/taboo/room'
import {
  clearSolo,
  countOf,
  currentCard,
  newSolo,
  parseSolo,
  playSolo,
  releaseOutcome,
  swipeOutcome,
  undoSolo,
} from '~/lib/taboo/solo'
import type { SoloState } from '~/lib/taboo/solo'
import { useReducedMotion } from '~/lib/use-reduced-motion'
import { BACK, CARD_PX, drawCardFront, loadCardFonts } from './card-art'
import { isMuted, play as playSound, setMuted } from './sounds'
import { ActionBar } from './ui'
import { useWakeLock } from './use-taboo'

type Deck = Array<[string, string[]]>

const STORE_KEY = 'taboo:solo'

const load = (cardCount: number) => {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORE_KEY)
  } catch {
    // Not remembered, that is all.
  }
  return parseSolo(saved, cardCount) ?? newSolo(cardCount, Math.random)
}

/**
 * Tabu around a single phone: one card at a time, swiped left (a tabu), right
 * (a point) or up (the next one).
 */
const SoloCards = () => {
  const [deck, setDeck] = useState<Deck | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    // The whole deck, once: from here on it works without a connection.
    Promise.all([import('~/lib/taboo/cards.json'), loadCardFonts()]).then(
      ([file]) => alive && setDeck(file.default as Deck),
      () => alive && setFailed(true),
    )
    return () => {
      alive = false
    }
  }, [])
  if (failed)
    return <p>Não foi possível carregar as cartas. Recarregue a página.</p>
  return deck ? <Table cards={deck} /> : <div className="h-[70svh]" />
}

const Table = ({ cards }: { cards: Deck }) => {
  const [state, setState] = useState<SoloState>(() => load(cards.length))
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state))
    } catch {
      // Not remembered, that is all.
    }
  }, [state])
  const [muted, setMutedState] = useState(isMuted)
  useWakeLock(true)

  const cardId = currentCard(state)
  const [word, taboo] = cards[cardId]
  const { cardRef, stampRef, shownId, leave, handlers } = useSwipe(
    cardId,
    (outcome) => {
      playSound(outcome === 'skipped' ? 'skip' : outcome)
      if (outcome === 'taboo') navigator.vibrate?.(200)
      setState((s) => playSolo(s, outcome, cards.length, Math.random))
    },
  )
  const [shownWord, shownTaboo] = cards[shownId]

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable]')) return
      const outcome = KEYS[event.key]
      if (!outcome) return
      event.preventDefault()
      leave(outcome)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave])

  return (
    <div data-testid="taboo-solo">
      {/* On a phone, one screen down to the action bar, under the tabs. */}
      <div className="flex flex-col gap-sm max-tablet:h-[calc(100svh_-_8.5rem_-_env(safe-area-inset-bottom,0px))] max-tablet:min-h-[24rem] tablet:gap-md">
        <div className="flex items-stretch justify-between gap-xs">
          <Count
            label="Tabus"
            count={countOf(state, 'taboo')}
            className="border-team-red-ink text-team-red-ink"
            testId="taboo-solo-taboos"
          />
          <div className="flex items-center gap-xs mobile:gap-sm">
            <Button
              size="sm"
              className="size-[40px]"
              aria-label="Desfazer a última carta"
              title="Desfazer"
              disabled={state.results.length === 0}
              onClick={() => setState(undoSolo)}
              testId="taboo-solo-undo"
            >
              ↩
            </Button>
            <Button
              size="sm"
              className="h-[40px]"
              disabled={state.results.length === 0}
              onClick={() => {
                if (window.confirm('Zerar a contagem?')) setState(clearSolo)
              }}
              testId="taboo-solo-clear"
            >
              Zerar
            </Button>
            <Button
              size="sm"
              className="size-[40px]"
              aria-label={muted ? 'Ligar o som' : 'Desligar o som'}
              onClick={() => {
                setMuted(!muted)
                setMutedState(!muted)
              }}
            >
              {muted ? '🔇' : '🔊'}
            </Button>
          </div>
          <Count
            label="Pontos"
            count={countOf(state, 'correct')}
            className="border-success-ink text-success-ink"
            testId="taboo-solo-points"
          />
        </div>

        <div
          className="[container-type:size] relative -mx-md flex min-h-0 flex-1 items-center justify-center overflow-hidden border-y-2 border-accent bg-accent-background p-md tablet:mx-0 tablet:h-[min(50vh,34rem)] tablet:min-h-72 tablet:flex-none tablet:border-2"
          data-testid="taboo-solo-table"
        >
          <div
            ref={cardRef}
            {...handlers}
            className="relative aspect-[5/7] w-[min(100cqw,100cqh*5/7)] cursor-grab touch-none select-none [-webkit-touch-callout:none] active:cursor-grabbing"
            data-testid="taboo-solo-card"
            data-card={shownId}
          >
            <CardCanvas
              card={{ id: shownId, word: shownWord, taboo: shownTaboo }}
            />
            <div
              ref={stampRef}
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-[44%] mx-auto w-fit border-2 bg-background px-md py-xs text-lg opacity-0 wght-bold"
            />
          </div>
          <div className="sr-only" aria-live="polite">
            Carta: {word}. Proibidas: {taboo.join(', ')}.
          </div>
        </div>
      </div>

      <div className="tablet:mt-md">
        <ActionBar>
          {ACTIONS.map(({ outcome, label, arrow, tone }) => (
            <Button
              key={outcome}
              tone={tone}
              className="min-h-xl flex-1 whitespace-nowrap wght-bold tablet:flex-none tablet:px-md"
              onClick={() => leave(outcome)}
              testId={`taboo-solo-${outcome}`}
            >
              <span aria-hidden className="max-[359px]:hidden">
                {arrow}
              </span>
              {label}
            </Button>
          ))}
        </ActionBar>
      </div>
    </div>
  )
}

const KEYS: Partial<Record<string, PlayedOutcome>> = {
  ArrowLeft: 'taboo',
  ArrowUp: 'skipped',
  ArrowRight: 'correct',
}

/** In the order of the swipes, so the buttons also explain them. */
const ACTIONS = [
  { outcome: 'taboo', label: 'Tabu', arrow: '←', tone: 'danger' },
  { outcome: 'skipped', label: 'Próxima', arrow: '↑', tone: 'accent' },
  { outcome: 'correct', label: 'Ponto', arrow: '→', tone: 'success' },
] as const

const Count = ({
  label,
  count,
  className,
  testId,
}: {
  label: string
  count: number
  className: string
  testId: string
}) => (
  <div
    className={`flex min-w-[64px] flex-col items-center border px-xs py-xs ${className}`}
  >
    <span
      className="text-lg leading-none tabular-nums wght-bold"
      data-testid={testId}
    >
      {count}
    </span>
    <span className="text-xs leading-tight">{label}</span>
  </div>
)

/** The card's face, the same drawing the 3D table uses. */
const CardCanvas = ({ card }: { card: CardFace }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, CARD_PX.width, CARD_PX.height)
    ctx.drawImage(drawCardFront(card, BACK), 0, 0)
    // The id says which card it is; the object is new on every render.
  }, [card.id])
  return (
    <canvas
      ref={ref}
      width={CARD_PX.width}
      height={CARD_PX.height}
      aria-hidden
      className="block size-full"
    />
  )
}

const STAMPS: Record<PlayedOutcome, { text: string; color: string }> = {
  taboo: { text: 'Tabu!', color: 'var(--colors-team-red-ink)' },
  correct: { text: '+1', color: 'var(--colors-success-ink)' },
  skipped: { text: 'Próxima', color: 'var(--colors-accent)' },
}

const OUT_MS = 180
const IN_MS = 160
const BACK_MS = 220

/** Where the card is now, mid-animation or not. */
const positionOf = (element: HTMLElement) => {
  const { m41: x, m42: y } = new DOMMatrix(getComputedStyle(element).transform)
  return { x, y }
}

const transformAt = (x: number, y: number) =>
  `translate(${x}px, ${y}px) rotate(${Math.max(-12, Math.min(12, x / 20))}deg)`

/**
 * Moves the card: under the finger while it is down, then off the table or
 * back to the middle. `onPlay` runs as the card starts to leave; the card
 * drawn (`shownId`) only changes once it is gone, so two cards are never on the
 * table together. Everything goes straight to the element's style, not through
 * React, to keep up with the finger.
 */
const useSwipe = (cardId: number, onPlay: (outcome: PlayedOutcome) => void) => {
  const cardRef = useRef<HTMLDivElement>(null)
  const stampRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const [shownId, setShownId] = useState(cardId)
  const [leaving, setLeaving] = useState(false)
  const leavingRef = useRef(false)
  const drag = useRef<{
    pointerId: number
    startX: number
    startY: number
    x: number
    y: number
    /** The last moves, for the speed at release. */
    trail: Array<{ x: number; y: number; at: number }>
  } | null>(null)
  const onPlayRef = useRef(onPlay)
  useLayoutEffect(() => {
    onPlayRef.current = onPlay
  })

  const stamp = (outcome: PlayedOutcome | null) => {
    const element = stampRef.current
    if (!element) return
    element.style.opacity = outcome ? '1' : '0'
    if (!outcome) return
    element.textContent = STAMPS[outcome].text
    element.style.color = STAMPS[outcome].color
    element.style.borderColor = STAMPS[outcome].color
  }

  /** The distance that counts as a swipe. */
  const threshold = () => Math.min(110, cardRef.current!.offsetWidth * 0.3)

  const leave = useCallback(
    (outcome: PlayedOutcome, speed = 0) => {
      const card = cardRef.current
      // One card at a time: a second tap while this one leaves is dropped.
      if (!card || leavingRef.current) return
      leavingRef.current = true
      setLeaving(true)
      drag.current = null
      onPlayRef.current(outcome)
      stamp(outcome)

      const from = positionOf(card)
      card.getAnimations().forEach((animation) => animation.cancel())
      card.style.transform = transformAt(from.x, from.y)
      const table = card.parentElement!
      // Far enough to be off the table, tilted corners included.
      const sideways = (table.offsetWidth + card.offsetWidth) / 2 + 80
      const to =
        outcome === 'skipped'
          ? { x: from.x, y: -(table.offsetHeight + card.offsetHeight) / 2 - 40 }
          : { x: outcome === 'taboo' ? -sideways : sideways, y: from.y }
      const distance = Math.hypot(to.x - from.x, to.y - from.y)
      const animation = reducedMotion
        ? card.animate({ opacity: 0 }, { duration: 100, fill: 'forwards' })
        : card.animate(
            { transform: transformAt(to.x, to.y) },
            {
              // It leaves at the finger's speed, when that is faster.
              duration: speed
                ? Math.max(90, Math.min(OUT_MS, distance / speed))
                : OUT_MS,
              easing: speed ? 'linear' : 'ease-in',
              fill: 'forwards',
            },
          )
      animation.onfinish = () => {
        leavingRef.current = false
        setLeaving(false)
      }
    },
    [reducedMotion],
  )

  // Once nothing is leaving, the current card comes in: the next one, or the
  // one taken back.
  const first = useRef(true)
  useLayoutEffect(() => {
    if (!leaving) setShownId(cardId)
  }, [leaving, cardId])
  useLayoutEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const card = cardRef.current
    if (!card || leaving) return
    drag.current = null
    stamp(null)
    card.getAnimations().forEach((animation) => animation.cancel())
    card.style.transform = ''
    card.animate(
      reducedMotion
        ? { opacity: [0, 1] }
        : { opacity: [0, 1], transform: ['translate(0px, 32px)', 'none'] },
      { duration: IN_MS, easing: 'ease-out' },
    )
    // `leaving` too: a card taken back while it leaves is still the same one.
  }, [shownId, leaving])

  const settle = () => {
    const card = cardRef.current
    drag.current = null
    if (!card) return
    stamp(null)
    const { x, y } = positionOf(card)
    card.style.transform = ''
    if (reducedMotion) return
    card.animate(
      { transform: [transformAt(x, y), 'translate(0px, 0px) rotate(0deg)'] },
      { duration: BACK_MS, easing: 'cubic-bezier(0.3, 1.3, 0.6, 1)' },
    )
  }

  const handlers = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (leavingRef.current || drag.current || event.button !== 0) return
      const card = event.currentTarget
      card.setPointerCapture(event.pointerId)
      // Caught on its way in or back, it goes on from where it is.
      const { x, y } = positionOf(card)
      card.getAnimations().forEach((animation) => animation.cancel())
      card.style.transform = transformAt(x, y)
      drag.current = {
        pointerId: event.pointerId,
        startX: event.clientX - x,
        startY: event.clientY - y,
        x,
        y,
        trail: [{ x, y, at: event.timeStamp }],
      }
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current
      if (d?.pointerId !== event.pointerId) return
      d.x = event.clientX - d.startX
      const y = event.clientY - d.startY
      // Down does nothing, so it resists.
      d.y = y > 0 ? y * 0.25 : y
      d.trail.push({ x: d.x, y: d.y, at: event.timeStamp })
      while (d.trail.length > 2 && event.timeStamp - d.trail[0].at > 80)
        d.trail.shift()
      event.currentTarget.style.transform = transformAt(d.x, d.y)
      stamp(swipeOutcome(d.x, d.y, threshold()))
    },
    onPointerUp: (event: ReactPointerEvent<HTMLDivElement>) => {
      const d = drag.current
      if (d?.pointerId !== event.pointerId) return
      const { x, y, at } = d.trail[0]
      // A finger that stopped before lifting has a long last interval.
      const elapsed = Math.max(1, event.timeStamp - at)
      const vx = (d.x - x) / elapsed
      const vy = (d.y - y) / elapsed
      const outcome = releaseOutcome(d.x, d.y, vx, vy, threshold())
      if (outcome) leave(outcome, Math.hypot(vx, vy))
      else settle()
    },
    onPointerCancel: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (drag.current?.pointerId === event.pointerId) settle()
    },
  }

  return { cardRef, stampRef, shownId, leave, handlers }
}

export default SoloCards
