import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import type { Theme } from 'vitepress'
import PostList from './components/PostList.vue'
import PostMeta from './components/PostMeta.vue'
import CppRun from './components/CppRun.vue'
import TagIndex from './components/TagIndex.vue'
import KnowledgeGraph from './components/KnowledgeGraph.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  // the date and tags sit above every post
  Layout: () => h(DefaultTheme.Layout, null, { 'doc-before': () => h(PostMeta) }),
  enhanceApp({ app }) {
    app.component('PostList', PostList)
    app.component('TagIndex', TagIndex)
    app.component('CppRun', CppRun)
    app.component('KnowledgeGraph', KnowledgeGraph)
  },
} satisfies Theme
