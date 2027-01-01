<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PayloadSiteSettings, SiteLink } from '@/types/payload'

const payloadUrl = import.meta.env.PUBLIC_PAYLOAD_URL || ''

const activePath = ref('/')
const isScrolled = ref(false)
const isMobileMenuOpen = ref(false)
const isDark = ref(false)
const mounted = ref(false)
const settings = ref<PayloadSiteSettings | null>(null)

const toggleButtonRef = ref<HTMLButtonElement | null>(null)
const closeButtonRef = ref<HTMLButtonElement | null>(null)
const overlayRef = ref<HTMLElement | null>(null)

// Fallback links if CMS hasn't been configured yet
const defaultLinks: SiteLink[] = [
  { label: 'Writing', linkType: 'internal', internalPath: '/' },
  { label: 'All Articles', linkType: 'internal', internalPath: '/articles' },
  { label: 'About', linkType: 'internal', internalPath: '/about' },
]

const links = computed<SiteLink[]>(() => settings.value?.navLinks?.length
  ? settings.value.navLinks
  : defaultLinks,
)

const themeButtonTitle = computed(() =>
  isDark.value ? 'Switch to light mode (Alt+Shift+D)' : 'Switch to dark mode (Alt+Shift+D)',
)

function resolveLinkHref(link: SiteLink): string {
  if (link.linkType === 'external') {
    return link.externalUrl ?? '#'
  }
  return link.internalPath ?? '/'
}

function isActiveLink(link: SiteLink): boolean {
  if (link.linkType === 'external') {
    return false
  }
  const target = link.internalPath ?? '/'
  if (target === '/') {
    return activePath.value === '/'
  }
  return activePath.value === target || activePath.value.startsWith(`${target}/`)
}

function syncScrolledState() {
  isScrolled.value = window.scrollY > 10
}

function syncThemeState() {
  isDark.value = document.documentElement.getAttribute('data-theme') === 'dark'
}

async function openMobileMenu() {
  isMobileMenuOpen.value = true
  document.body.style.overflow = 'hidden'
  await nextTick()
  window.requestAnimationFrame(() => {
    window.requestAnimationFrame(() => {
      if (isMobileMenuOpen.value) {
        closeButtonRef.value?.focus({ preventScroll: true })
      }
    })
  })
}

function closeMobileMenu(restoreFocus = true) {
  if (!isMobileMenuOpen.value) return
  isMobileMenuOpen.value = false
  document.body.style.overflow = ''
  if (restoreFocus) {
    toggleButtonRef.value?.focus({ preventScroll: true })
  }
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (!isMobileMenuOpen.value || !overlayRef.value) {
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    closeMobileMenu(true)
    return
  }

  if (event.key === 'Tab') {
    const focusable = Array.from(
      overlayRef.value.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    )
    if (!focusable.length) return

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    const active = document.activeElement

    if (event.shiftKey && (active === first || !overlayRef.value.contains(active))) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && (active === last || !overlayRef.value.contains(active))) {
      event.preventDefault()
      first.focus()
    }
  }
}

onMounted(async () => {
  mounted.value = true
  activePath.value = window.location.pathname

  syncThemeState()
  syncScrolledState()
  window.addEventListener('scroll', syncScrolledState, { passive: true })
  window.addEventListener('themechange', syncThemeState)
  document.addEventListener('keydown', handleDocumentKeydown)

  if (!payloadUrl) {
    return
  }

  try {
    const response = await fetch(`${payloadUrl}/api/globals/site_settings`)
    if (response.ok) {
      settings.value = (await response.json()) as PayloadSiteSettings
    }
  } catch {
    // Keep fallback links when the CMS is unreachable.
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', syncScrolledState)
  window.removeEventListener('themechange', syncThemeState)
  document.removeEventListener('keydown', handleDocumentKeydown)
  document.body.style.overflow = ''
})
</script>

<template>
  <header :class="['site-header', { 'is-scrolled': isScrolled }]">
    <div class="container site-header__inner">
      <a href="/" class="site-logo" aria-label="Jacky FAN home">
        <span class="site-logo__dot" />Jacky FAN's Blog
      </a>
      <nav class="site-nav" aria-label="Primary">
        <div class="site-nav__links">
          <template v-for="link in links" :key="link.id ?? link.label">
            <a
              v-if="link.linkType === 'internal'"
              :href="resolveLinkHref(link)"
              :class="['site-nav__link', { 'site-nav__link--active': isActiveLink(link) }]"
              :aria-current="isActiveLink(link) ? 'page' : undefined"
            >
              {{ link.label }}
            </a>
            <a
              v-else
              :href="resolveLinkHref(link)"
              class="site-nav__link"
              target="_blank"
              rel="noopener"
            >
              {{ link.label }}
            </a>
          </template>
        </div>
        <button
          type="button"
          class="theme-toggle"
          aria-label="Dark mode"
          :aria-pressed="isDark ? 'true' : 'false'"
          :title="themeButtonTitle"
        >
          <svg class="theme-toggle__icon--sun" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="3" fill="currentColor" />
            <path d="M8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M2.929 2.929l1.06 1.06m8.486 8.486l1.06 1.06M2.929 13.071l1.06-1.06m8.486-8.486l1.06-1.06" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" />
          </svg>
          <svg class="theme-toggle__icon--moon" viewBox="0 0 16 16" fill="none">
            <path d="M13.5 10.5a6 6 0 01-7.5-7.5A6 6 0 1013.5 10.5z" fill="currentColor" />
          </svg>
        </button>
        <button
          ref="toggleButtonRef"
          type="button"
          :class="['mobile-nav-toggle', { 'mobile-nav-toggle--open': isMobileMenuOpen }]"
          :aria-expanded="isMobileMenuOpen"
          aria-controls="mobile-nav-overlay"
          aria-label="Toggle navigation menu"
          @click="isMobileMenuOpen ? closeMobileMenu(true) : openMobileMenu()"
        >
          <span />
          <span />
          <span />
        </button>
      </nav>
    </div>
  </header>

  <Teleport v-if="mounted" to="body">
    <div
      ref="overlayRef"
      :class="['mobile-nav-overlay', { 'mobile-nav-overlay--open': isMobileMenuOpen }]"
      id="mobile-nav-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation menu"
      :aria-hidden="!isMobileMenuOpen"
    >
      <button
        ref="closeButtonRef"
        class="mobile-nav-overlay__close"
        type="button"
        aria-label="Close navigation menu"
        @click="closeMobileMenu(true)"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
      <nav class="mobile-nav-overlay__nav" aria-label="Mobile navigation">
        <template v-for="(link, index) in links" :key="link.id ?? link.label">
          <a
            v-if="link.linkType === 'internal'"
            :href="resolveLinkHref(link)"
            :class="['mobile-nav-overlay__link', { 'mobile-nav-overlay__link--active': isActiveLink(link) }]"
            :style="{ animationDelay: `${0.1 + index * 0.08}s` }"
            :aria-current="isActiveLink(link) ? 'page' : undefined"
          >
            {{ link.label }}
          </a>
          <a
            v-else
            :href="resolveLinkHref(link)"
            class="mobile-nav-overlay__link"
            :style="{ animationDelay: `${0.1 + index * 0.08}s` }"
            target="_blank"
            rel="noopener"
          >
            {{ link.label }}
          </a>
        </template>
      </nav>
    </div>
  </Teleport>
</template>
