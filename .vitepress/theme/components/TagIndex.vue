<script setup lang="ts">
import { computed } from 'vue'
import { data as posts } from '../posts.data'
import PostList from './PostList.vue'

const tags = computed(() => [...new Set(posts.flatMap(p => p.tags))].sort())
const count = (t: string) => posts.filter(p => p.tags.includes(t)).length
</script>

<template>
  <div class="tag-cloud">
    <a v-for="t in tags" :key="t" class="tag" :href="'#' + t">#{{ t }} <span>{{ count(t) }}</span></a>
  </div>
  <section v-for="t in tags" :key="t">
    <h2 :id="t">#{{ t }}</h2>
    <PostList :tag="t" />
  </section>
</template>
