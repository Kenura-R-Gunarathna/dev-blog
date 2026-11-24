<script setup lang="ts">
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'

const { frontmatter, page } = useData()
const isPost = computed(() => page.value.relativePath.startsWith('posts/'))
const date = computed(() => {
  const d = frontmatter.value.date
  return d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
})
</script>

<template>
  <div v-if="isPost" class="post-meta">
    <time v-if="date">{{ date }}</time>
    <a v-for="t in frontmatter.tags ?? []" :key="t" class="tag" :href="withBase('/tags#' + t)">#{{ t }}</a>
  </div>
</template>
