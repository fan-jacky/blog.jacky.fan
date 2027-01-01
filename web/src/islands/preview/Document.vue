<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PayloadPost, PayloadPostSummary } from '@/types/payload'
import TableOfContent from './TableOfContent.vue'
import ContentBlocksRenderer from './content/ContentBlocksRenderer.vue'
import {
    buildArticlePath,
    estimateContentBlocksReadTime,
    extractContentBlocksTableOfContents,
    formatPayloadDate,
    getPrimaryPayloadTag,
    parsePayloadTags,
    resolvePayloadMediaAlt,
    resolvePayloadMediaUrl,
} from './payloadPost'

const props = defineProps<{
    post: PayloadPost
    relatedPosts?: PayloadPostSummary[]
}>()

const payloadUrl = import.meta.env.PUBLIC_PAYLOAD_URL || ''
const formattedDate = computed(() => formatPayloadDate(props.post.publishedDate))
const contentBlocks = computed(() => props.post.content ?? [])
const readTime = computed(() => estimateContentBlocksReadTime(contentBlocks.value))
const hasContent = computed(() => contentBlocks.value.length > 0)
const tags = computed(() => parsePayloadTags(props.post.tags))
const primaryTag = computed(() => getPrimaryPayloadTag(props.post.tags))
const tocLinks = computed(() => extractContentBlocksTableOfContents(contentBlocks.value))
const hasToc = computed(() => tocLinks.value.length > 0)
const heroImageUrl = computed(() => resolvePayloadMediaUrl(props.post.featuredImage, payloadUrl))
const heroImageAlt = computed(() => resolvePayloadMediaAlt(props.post.title, props.post.featuredImage))
const relatedPosts = computed(() => props.relatedPosts ?? [])

const heroImageFailed = ref(false)
const failedRelatedIds = ref<Record<string, boolean>>({})

watch(heroImageUrl, () => {
    heroImageFailed.value = false
})

function markRelatedImageFailed(id: string | number) {
    failedRelatedIds.value = {
        ...failedRelatedIds.value,
        [String(id)]: true,
    }
}
</script>

<template>
    <article>
        <div class="article-page__hero reveal">
            <div v-if="heroImageUrl && !heroImageFailed" class="article-page__hero-image">
                <img :src="heroImageUrl" :alt="heroImageAlt" @error="heroImageFailed = true">
            </div>
            <div v-else class="article-page__hero-image article-page__hero-placeholder media-fallback" aria-hidden="true">
                <span v-if="primaryTag" class="media-fallback__tag">{{ primaryTag }}</span>
                <span class="media-fallback__title">{{ post.title }}</span>
            </div>
        </div>

        <header :class="['article-page__header reveal', { 'article-page__header--with-toc': hasToc }]">
            <div v-if="tags.length || post.status === 'draft'" class="article-page__tags">
                <a
                    v-for="tag in tags"
                    :key="tag"
                    :href="`/articles?tag=${encodeURIComponent(tag)}`"
                    class="tag-pill tag-pill--link"
                >
                    {{ tag }}
                </a>
                <span v-if="post.status === 'draft'" class="tag-pill">Draft</span>
            </div>
            <h1 class="article-page__title">{{ post.title }}</h1>
            <p v-if="post.description" class="article-page__excerpt">{{ post.description }}</p>
            <div class="article-page__meta">
                <span v-if="formattedDate">{{ formattedDate }}</span>
                <span v-if="formattedDate && post.author">·</span>
                <span v-if="post.author">{{ post.author }}</span>
                <span v-if="formattedDate || post.author">·</span>
                <span>{{ readTime }} min read</span>
            </div>
        </header>

        <div :class="['article-page__layout', { 'article-page__layout--with-toc': hasToc }]">
            <div class="article-page__body reveal">
                <div v-if="hasToc" class="article-page__toc-mobile">
                    <TableOfContent :links="tocLinks" variant="mobile" />
                </div>

                <ContentBlocksRenderer v-if="hasContent" :blocks="contentBlocks" />
                <p v-else class="article-page__empty">No content yet.</p>

                <section class="article-author">
                    <div class="article-author__label">Written by</div>
                    <div class="article-author__card">
                        <div class="article-author__avatar">JF</div>
                        <div>
                            <h2 class="article-author__name">{{ post.author || 'Jacky FAN' }}</h2>
                            <p class="article-author__bio">Frontend developer based in Hong Kong. Writing about web development, dev tooling, self-hosting, and the occasional hardware experiment.</p>
                        </div>
                        <div class="article-author__links">
                            <a href="https://jacky.fan" target="_blank" rel="noopener" class="article-author__link" aria-label="Portfolio">
                                <svg viewBox="0 0 16 16" fill="none"><rect x="2" y="2" width="12" height="12" rx="2.5" stroke="currentColor" stroke-width="1.2" /><circle cx="8" cy="8" r="2.5" stroke="currentColor" stroke-width="1.2" /></svg>
                            </a>
                            <a href="https://github.com/redfrogsss" target="_blank" rel="noopener" class="article-author__link" aria-label="GitHub">
                                <svg viewBox="0 0 16 16" fill="none"><path d="M8 1C4.13 1 1 4.13 1 8c0 3.1 2 5.72 4.78 6.65.35.06.48-.15.48-.33v-1.17c-1.94.42-2.35-.94-2.35-.94-.32-.81-.78-1.03-.78-1.03-.63-.43.05-.42.05-.42.7.05 1.07.72 1.07.72.62 1.07 1.64.76 2.04.58.06-.45.24-.76.44-.94-1.56-.18-3.2-.78-3.2-3.47 0-.77.27-1.4.72-1.89-.07-.17-.31-.88.07-1.83 0 0 .58-.19 1.9.71a6.6 6.6 0 013.48 0c1.32-.9 1.9-.71 1.9-.71.38.95.14 1.66.07 1.83.45.49.72 1.12.72 1.89 0 2.7-1.64 3.29-3.21 3.46.25.22.48.65.48 1.3v1.93c0 .18.12.4.48.33A7 7 0 0015 8c0-3.87-3.13-7-7-7z" fill="currentColor" /></svg>
                            </a>
                            <button
                                type="button"
                                class="article-author__link"
                                popovertarget="rss-popover"
                                aria-label="Subscribe via RSS"
                            >
                                <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="3" cy="13" r="1.5" fill="currentColor" /><path d="M1 6a9 9 0 019 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /><path d="M1 2a13 13 0 0113 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
                            </button>
                        </div>
                    </div>
                </section>

                <section v-if="relatedPosts.length" class="article-related">
                    <div class="article-related__header">
                        <span class="article-related__title">Continue Reading</span>
                        <a href="/articles" class="article-related__view-all">View all articles →</a>
                    </div>
                    <div class="article-related__grid">
                        <a
                            v-for="relatedPost in relatedPosts"
                            :key="relatedPost.id"
                            :href="buildArticlePath(relatedPost.slug)"
                            class="article-card"
                        >
                            <div class="article-card__image">
                                <img
                                    v-if="resolvePayloadMediaUrl(relatedPost.featuredImage, payloadUrl) && !failedRelatedIds[String(relatedPost.id)]"
                                    :src="resolvePayloadMediaUrl(relatedPost.featuredImage, payloadUrl)"
                                    :alt="resolvePayloadMediaAlt(relatedPost.title, relatedPost.featuredImage)"
                                    loading="lazy"
                                    @error="markRelatedImageFailed(relatedPost.id)"
                                >
                                <div v-else class="article-card__placeholder media-fallback" aria-hidden="true">
                                    <span v-if="getPrimaryPayloadTag(relatedPost.tags)" class="media-fallback__tag">{{ getPrimaryPayloadTag(relatedPost.tags) }}</span>
                                    <span class="media-fallback__title">{{ relatedPost.title }}</span>
                                </div>
                            </div>
                            <div class="article-card__body">
                                <div class="article-card__meta">
                                    <span v-if="getPrimaryPayloadTag(relatedPost.tags)" class="tag-pill">{{ getPrimaryPayloadTag(relatedPost.tags) }}</span>
                                    <span v-if="relatedPost.publishedDate">{{ formatPayloadDate(relatedPost.publishedDate) }}</span>
                                </div>
                                <h3 class="article-card__title">{{ relatedPost.title }}</h3>
                            </div>
                        </a>
                    </div>
                </section>
            </div>

            <aside v-if="hasToc" class="article-page__toc-rail">
                <TableOfContent :links="tocLinks" variant="desktop" />
            </aside>
        </div>
    </article>
</template>
