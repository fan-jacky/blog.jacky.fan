import type { PayloadTocLink } from '@/types/payload'

export interface TocSpyState {
  activeId: string
  activeIndex: number
  activeText: string
  total: number
}

interface ResolvedHeading {
  link: PayloadTocLink
  element: HTMLElement
  index: number
}

const HEADING_TOP_OFFSET_PX = 120

function findLastHeadingAboveOffset(headings: readonly ResolvedHeading[]): ResolvedHeading | null {
  let lastAbove: ResolvedHeading | null = null
  for (const item of headings) {
    if (item.element.getBoundingClientRect().top <= HEADING_TOP_OFFSET_PX) {
      lastAbove = item
    }
  }
  return lastAbove
}

export function observeArticleHeadings(
  links: readonly PayloadTocLink[],
  onChange: (state: TocSpyState) => void,
): () => void {
  if (!links.length || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  const total = links.length
  const resolved: ResolvedHeading[] = []

  for (let index = 0; index < links.length; index += 1) {
    const link = links[index]
    const element = document.getElementById(link.id)
    if (element) {
      resolved.push({ link, element, index })
    }
  }

  if (!resolved.length) {
    const first = links[0]
    onChange({
      activeId: first.id,
      activeIndex: 0,
      activeText: first.text,
      total,
    })
    return () => {}
  }

  let lastActiveId: string | null = null

  const emit = (item: ResolvedHeading): void => {
    if (item.link.id === lastActiveId) return
    lastActiveId = item.link.id
    onChange({
      activeId: item.link.id,
      activeIndex: item.index,
      activeText: item.link.text,
      total,
    })
  }

  const initial = findLastHeadingAboveOffset(resolved) ?? resolved[0]
  emit(initial)

  if (!('IntersectionObserver' in window)) {
    return () => {}
  }

  const visibleIds = new Set<string>()
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          visibleIds.add(entry.target.id)
        } else {
          visibleIds.delete(entry.target.id)
        }
      }

      const firstVisible = resolved.find((item) => visibleIds.has(item.link.id))
      if (firstVisible) {
        emit(firstVisible)
        return
      }

      const lastAbove = findLastHeadingAboveOffset(resolved)
      emit(lastAbove ?? resolved[0])
    },
    {
      rootMargin: '-88px 0px -65% 0px',
      threshold: 0,
    },
  )

  for (const item of resolved) {
    observer.observe(item.element)
  }

  return () => {
    observer.disconnect()
  }
}
