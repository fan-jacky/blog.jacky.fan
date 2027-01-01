<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { PayloadTocLink } from '@/types/payload'
import IconsTableOfContent from './icons/TableOfContent.vue'

const props = withDefaults(
  defineProps<{
    links: PayloadTocLink[]
    variant?: 'desktop' | 'mobile'
  }>(),
  {
    variant: 'desktop',
  },
)

const activeId = ref('')
const detailsRef = ref<HTMLDetailsElement | null>(null)
let observer: IntersectionObserver | null = null

function teardownObserver() {
  if (observer) {
    observer.disconnect()
    observer = null
  }
}

async function setupObserver() {
  teardownObserver()
  await nextTick()

  if (!props.links.length || typeof window === 'undefined') {
    activeId.value = ''
    return
  }

  const headings = props.links
    .map((link) => document.getElementById(link.id))
    .filter((el): el is HTMLElement => el !== null)

  if (!headings.length) {
    activeId.value = props.links[0]?.id ?? ''
    return
  }

  activeId.value = headings[0].id

  if (!('IntersectionObserver' in window)) {
    return
  }

  const visibleHeadings = new Set<string>()
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          visibleHeadings.add(entry.target.id)
        } else {
          visibleHeadings.delete(entry.target.id)
        }
      }

      const firstVisible = headings.find((heading) => visibleHeadings.has(heading.id))
      if (firstVisible) {
        activeId.value = firstVisible.id
        return
      }

      let lastAbove: HTMLElement | null = null
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top <= 120) {
          lastAbove = heading
        }
      }
      if (lastAbove) {
        activeId.value = lastAbove.id
      }
    },
    {
      rootMargin: '-88px 0px -65% 0px',
      threshold: 0,
    },
  )

  for (const heading of headings) {
    observer.observe(heading)
  }
}

function handleMobileLinkClick() {
  if (detailsRef.value) {
    detailsRef.value.open = false
  }
}

onMounted(() => {
  void setupObserver()
})

watch(
  () => props.links.map((link) => link.id).join('|'),
  () => {
    void setupObserver()
  },
)

onBeforeUnmount(() => {
  teardownObserver()
})
</script>

<template>
  <details
    v-if="links.length && variant === 'mobile'"
    ref="detailsRef"
    class="article-toc article-toc--mobile"
    data-article-toc
  >
    <summary class="article-toc__summary">
      <span class="article-toc__summary-label">
        <IconsTableOfContent class="article-toc__icon" aria-hidden="true" />
        Table of Contents
      </span>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        stroke-width="1.75"
        stroke="currentColor"
        class="article-toc__chevron"
        aria-hidden="true"
      >
        <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
      </svg>
    </summary>
    <nav aria-label="Table of Contents">
      <ul class="article-toc__list">
        <li
          v-for="link in links"
          :key="link.id"
          :class="['article-toc__item', { 'article-toc__item--sub': link.depth > 2 }]"
        >
          <a
            :href="`#${link.id}`"
            :class="['article-toc__link', { 'article-toc__link--active': activeId === link.id }]"
            :aria-current="activeId === link.id ? 'true' : undefined"
            @click="handleMobileLinkClick"
          >
            {{ link.text }}
          </a>
        </li>
      </ul>
    </nav>
  </details>
  <nav
    v-else-if="links.length"
    class="article-toc"
    aria-label="Table of Contents"
    data-article-toc
  >
    <h2 class="article-toc__title">
      <IconsTableOfContent class="article-toc__icon" aria-hidden="true" />
      Table of Contents
    </h2>
    <ul class="article-toc__list">
      <li
        v-for="link in links"
        :key="link.id"
        :class="['article-toc__item', { 'article-toc__item--sub': link.depth > 2 }]"
      >
        <a
          :href="`#${link.id}`"
          :class="['article-toc__link', { 'article-toc__link--active': activeId === link.id }]"
          :aria-current="activeId === link.id ? 'true' : undefined"
        >
          {{ link.text }}
        </a>
      </li>
    </ul>
  </nav>
</template>
