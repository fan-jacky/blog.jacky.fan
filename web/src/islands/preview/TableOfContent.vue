<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PayloadTocLink } from '@/types/payload'
import {
  closePopoverSmoothly,
  ensurePopoverPolyfill,
  supportsTopLayerExit,
} from '@/lib/popover'
import { observeArticleHeadings } from '@/lib/tocScrollSpy'
import IconsTableOfContent from './icons/TableOfContent.vue'

const props = defineProps<{
  links: PayloadTocLink[]
}>()

const popoverRef = ref<HTMLElement | null>(null)
const activeId = ref('')
const activeIndex = ref(0)
const activeText = ref('')
const total = ref(0)
let stopObserving: (() => void) | null = null

function teardownObserver() {
  if (stopObserving) {
    stopObserving()
    stopObserving = null
  }
}

async function setupObserver() {
  teardownObserver()
  await nextTick()

  if (!props.links.length) {
    activeId.value = ''
    activeIndex.value = 0
    activeText.value = ''
    total.value = 0
    return
  }

  stopObserving = observeArticleHeadings(props.links, (state) => {
    activeId.value = state.activeId
    activeIndex.value = state.activeIndex
    activeText.value = state.activeText
    total.value = state.total
  })
}

function handleBeforeToggle(event: Event) {
  if ('newState' in event && event.newState === 'open' && popoverRef.value) {
    popoverRef.value.removeAttribute('data-closing')
  }
}

function handleToggle(event: Event) {
  if ('newState' in event && event.newState === 'open' && popoverRef.value) {
    const activeLink = popoverRef.value.querySelector<HTMLElement>('.article-toc-popover__link--active')
    activeLink?.scrollIntoView({ block: 'nearest' })
  }
}

function handleCloseClick(event: MouseEvent) {
  if (!popoverRef.value || supportsTopLayerExit()) return
  event.preventDefault()
  void closePopoverSmoothly(popoverRef.value)
}

function handleLinkClick() {
  if (!popoverRef.value) return
  void closePopoverSmoothly(popoverRef.value)
}

onMounted(() => {
  ensurePopoverPolyfill()
  void setupObserver()
})

watch(
  () => props.links.map((link) => `${link.id}:${link.text}`).join('|'),
  () => {
    void setupObserver()
  },
)

onBeforeUnmount(() => {
  teardownObserver()
})
</script>

<template>
  <template v-if="links.length">
    <button
      type="button"
      class="article-toc-trigger"
      popovertarget="article-toc-popover"
      aria-label="Open table of contents"
      data-toc-trigger
    >
      <IconsTableOfContent class="article-toc-trigger__icon" aria-hidden="true" />
      <span class="article-toc-trigger__label" data-toc-active-label>
        {{ activeText || links[0].text }}
      </span>
      <span class="article-toc-trigger__count" data-toc-active-count>
        {{ `${activeIndex + 1}/${total || links.length}` }}
      </span>
    </button>

    <nav
      id="article-toc-popover"
      ref="popoverRef"
      class="article-toc-popover"
      popover="auto"
      aria-labelledby="article-toc-popover-title"
      data-article-toc
      data-lenis-prevent
      @beforetoggle="handleBeforeToggle"
      @toggle="handleToggle"
    >
      <div class="article-toc-popover__header">
        <div class="article-toc-popover__heading">
          <span class="article-toc-popover__badge" aria-hidden="true">
            <IconsTableOfContent />
          </span>
          <h2 id="article-toc-popover-title" class="article-toc-popover__title">
            On this page
          </h2>
        </div>
        <button
          type="button"
          class="article-toc-popover__close"
          popovertarget="article-toc-popover"
          popovertargetaction="hide"
          aria-label="Close table of contents"
          data-toc-close
          @click="handleCloseClick"
        >
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M4 4l8 8M12 4l-8 8"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </div>

      <ul class="article-toc-popover__list">
        <li
          v-for="link in links"
          :key="link.id"
          :class="[
            'article-toc-popover__item',
            { 'article-toc-popover__item--sub': link.depth > 2 },
          ]"
        >
          <a
            :href="`#${link.id}`"
            :class="[
              'article-toc-popover__link',
              { 'article-toc-popover__link--active': activeId === link.id },
            ]"
            :aria-current="activeId === link.id ? 'true' : undefined"
            :data-toc-link="link.id"
            @click="handleLinkClick"
          >
            {{ link.text }}
          </a>
        </li>
      </ul>
    </nav>
  </template>
</template>
