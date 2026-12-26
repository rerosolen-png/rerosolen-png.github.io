import type { APIRoute } from 'astro';

/** robots.txt gerado no build, para o endereço do sitemap acompanhar o `site` do astro.config.mjs. */
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap-index.xml', site)}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
