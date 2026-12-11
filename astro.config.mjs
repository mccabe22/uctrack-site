import { defineConfig } from 'astro/config';
import searchIndex from './scripts/search-index.mjs';
export default defineConfig({
  site: 'https://www.uctrack.com',
  trailingSlash: 'always',
  build: { format: 'directory' },
  // Stories keep WordPress's own typography; don't re-curl quotes.
  markdown: { smartypants: false },
  // Site search: builds dist/pagefind/ after each build.
  integrations: [searchIndex()],
});
