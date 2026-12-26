// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import sitemap from '@astrojs/sitemap';

/**
 * Configuração do Astro.
 *
 * - `site` (constante SITE_URL abaixo) gera as URLs canônicas, o sitemap, o
 *   robots.txt e os dados estruturados. Ele precisa ser o endereço em que o
 *   site REALMENTE abre: se apontar para um domínio fora do ar, o Google não
 *   indexa as páginas.
 * - `trailingSlash: 'always'` + `build.format: 'directory'` geram URLs
 *   estáveis (ex.: /tecidos/tricoline/), evitando conteúdo duplicado.
 * - `compressHTML: true` mantém o espaçamento entre elementos inline
 *   (o padrão 'jsx' do Astro 7 remove espaços entre tags).
 * - `fonts`: as fontes são baixadas no build e servidas pelo próprio site
 *   (sem requisições ao Google em produção), com fallbacks otimizados
 *   para evitar "pulo" de layout. Ver src/styles/global.css.
 */

/**
 * Endereço público do site. ÚNICO lugar a alterar na troca de domínio.
 *
 * Hoje o site abre em https://rerosolen-png.github.io. Quando o DNS de
 * rosolentextil.com.br estiver apontado para o GitHub Pages (ver README,
 * seção "Publicação"), troque para 'https://www.rosolentextil.com.br'.
 */
const SITE_URL = 'https://rerosolen-png.github.io';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'always',
  compressHTML: true,
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  fonts: [
    {
      // Texto corrido, navegação e botões.
      name: 'Inter',
      cssVariable: '--font-inter',
      provider: fontProviders.google(),
      weights: ['400 700'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
    },
    {
      // Títulos.
      name: 'Plus Jakarta Sans',
      cssVariable: '--font-jakarta',
      provider: fontProviders.google(),
      weights: ['600 800'],
      styles: ['normal'],
      subsets: ['latin'],
      fallbacks: ['sans-serif'],
    },
  ],
  integrations: [
    sitemap({
      filter: (page) => !page.includes('/404') && !page.includes('/orcamento'),
      lastmod: new Date(),
    }),
  ],
  image: {
    // Imagens de bancos externos (se usadas via URL) precisam ser autorizadas aqui.
    remotePatterns: [{ protocol: 'https', hostname: 'upload.wikimedia.org' }],
  },
});
