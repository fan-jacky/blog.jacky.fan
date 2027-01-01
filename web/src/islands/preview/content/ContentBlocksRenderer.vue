<script setup lang="ts">
import { computed } from 'vue'
import { sanitizeCkHtml } from '@/lib/ckHtml'
import type { PayloadContentBlock } from '@/types/payload'
import { extractTableOfContents } from '../payloadPost'
import PayloadCodeBlock from './PayloadCodeBlock.vue'
import SlateRenderer from './SlateRenderer.vue'
import TwoColumnImage from './TwoColumnImage.vue'

const props = defineProps<{
  blocks: PayloadContentBlock[]
}>()

const preparedBlocks = computed(() => {
  const headingIds = new Map<string, number>()

  return props.blocks.map((block, index) => {
    if (block.blockType === 'richText') {
      const initialHeadingIds = new Map(headingIds)
      extractTableOfContents(block.body ?? [], headingIds)
      return {
        block,
        key: `${block.blockType}-${block.id ?? index}`,
        initialHeadingIds,
      }
    }

    if (block.blockType === 'ckRichText') {
      return {
        block,
        key: `${block.blockType}-${block.id ?? index}`,
        html: sanitizeCkHtml(block.body ?? '', headingIds),
      }
    }

    return {
      block,
      key: `${block.blockType}-${block.id ?? index}`,
    }
  })
})
</script>

<template>
  <div class="article-content">
    <template v-for="entry in preparedBlocks" :key="entry.key">
      <SlateRenderer
        v-if="entry.block.blockType === 'richText'"
        :nodes="entry.block.body ?? []"
        :initial-heading-ids="entry.initialHeadingIds"
      />
      <div
        v-else-if="entry.block.blockType === 'ckRichText'"
        class="article-prose ck-rich-text"
        v-html="entry.html"
      />
      <PayloadCodeBlock
        v-else-if="entry.block.blockType === 'codeBlock'"
        :code="entry.block.code"
        :language="entry.block.language"
        :show-line-numbers="entry.block.showLineNumbers"
      />
      <TwoColumnImage
        v-else-if="entry.block.blockType === 'twoColumnImage'"
        :left-image="entry.block.leftImage"
        :left-caption="entry.block.leftCaption"
        :right-image="entry.block.rightImage"
        :right-caption="entry.block.rightCaption"
      />
    </template>
  </div>
</template>
