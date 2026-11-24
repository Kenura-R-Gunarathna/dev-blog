<script setup lang="ts">
import { computed } from 'vue'
import { withBase } from 'vitepress'
import { data as posts } from '../posts.data'

const props = defineProps<{ tag?: string, limit?: number }>()
const shown = computed(() => {
  const list = props.tag ? posts.filter(p => p.tags.includes(props.tag!)) : posts
  return props.limit ? list.slice(0, props.limit) : list
})
const fmt = (d: string) => d ? new Date(d + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
</script>

<template>
  <ul class="post-list">
    <li v-for="p in shown" :key="p.url">
      <time :datetime="p.date">{{ fmt(p.date) }}</time>
      <a class="post-title" :href="withBase(p.url)">{{ p.title }}</a>
      <p v-if="p.description" class="post-desc">{{ p.description }}</p>
      <div v-if="p.tags.length" class="post-tags">
        <a v-for="t in p.tags" :key="t" class="tag" :href="withBase('/tags#' + t)">#{{ t }}</a>
      </div>
    </li>
  </ul>
  <p v-if="!shown.length" class="post-empty">No posts yet.</p>
</template>
