<script setup lang="ts">
import { sanitizeCkHtml } from '@/lib/ckHtml'
import type { PayloadContentBlock } from '@/types/payload'
import PayloadCodeBlock from './PayloadCodeBlock.vue'
import SlateRenderer from './SlateRenderer.vue'
import TwoColumnImage from './TwoColumnImage.vue'

defineProps<{
  blocks: PayloadContentBlock[]
}>()
</script>

<template>
  <div class="article-content">
    <template v-for="(block, index) in blocks" :key="`${block.blockType}-${block.id ?? index}`">
      <SlateRenderer
        v-if="block.blockType === 'richText'"
        :nodes="block.body ?? []"
      />
      <div
        v-else-if="block.blockType === 'ckRichText'"
        class="article-prose ck-rich-text"
        v-html="sanitizeCkHtml(block.body ?? '')"
      />
      <PayloadCodeBlock
        v-else-if="block.blockType === 'codeBlock'"
        :code="block.code"
        :language="block.language"
        :show-line-numbers="block.showLineNumbers"
      />
      <TwoColumnImage
        v-else-if="block.blockType === 'twoColumnImage'"
        :left-image="block.leftImage"
        :left-caption="block.leftCaption"
        :right-image="block.rightImage"
        :right-caption="block.rightCaption"
      />
    </template>
  </div>
</template>
