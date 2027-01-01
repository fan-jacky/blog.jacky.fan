let polyfillRequested = false
let supportsDisplayTransition: boolean | undefined

export function ensurePopoverPolyfill(): void {
  if (polyfillRequested) return
  if (typeof window === 'undefined' || typeof HTMLElement === 'undefined') return
  polyfillRequested = true

  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    void import('@oddbird/popover-polyfill')
  }
}

function canTransitionDisplay(): boolean {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    !window.CSS?.supports?.('transition-behavior', 'allow-discrete') ||
    !document.body
  ) {
    return false
  }

  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransition = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransition
}

export function supportsTopLayerExit(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay())
}

export async function closePopoverSmoothly(element: HTMLElement): Promise<void> {
  if (!supportsTopLayerExit()) {
    element.setAttribute('data-closing', '')
    const animations = element.getAnimations({ subtree: true })
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise<void>((resolve) => window.setTimeout(resolve, 400)),
      ])
    }
    if (!element.hasAttribute('data-closing')) return
    element.removeAttribute('data-closing')
  }

  element.hidePopover()
}
