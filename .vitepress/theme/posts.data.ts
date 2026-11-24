// Every post across languages/, topics/, projects/, and meta/, newest first.
import { createContentLoader } from 'vitepress'

export interface Post {
  title: string
  url: string
  date: string
  description: string
  lang: string
  topic: string
  tags: string[]
}

declare const data: Post[]
export { data }

function formatDate(v: unknown): string {
  if (!v) return ''
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10)
  return String(v).slice(0, 10)
}

export default createContentLoader('{languages,topics,projects,meta}/**/*.md', {
  transform(raw): Post[] {
    const isDev = process.env.NODE_ENV !== 'production'
    return raw
      .filter(p => isDev || !p.frontmatter.draft)
      .map(p => ({
        title: p.frontmatter.title ?? p.url,
        url: p.url,
        date: formatDate(p.frontmatter.date),
        description: p.frontmatter.description ?? '',
        lang: p.frontmatter.lang ?? '',
        topic: p.frontmatter.topic ?? '',
        tags: p.frontmatter.tags ?? [],
      }))
      .sort((a, b) => b.date.localeCompare(a.date))
  },
})
