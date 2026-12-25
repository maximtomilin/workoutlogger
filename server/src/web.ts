import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

const DEFAULT_FOLDER = join(import.meta.dirname, '../web');

// The files the web app needs, except the page for a changing address: "/exercise/123" is
// answered with "exercise/[id].html", the way "expo export" names them
export async function webRoutes(app: FastifyInstance, folder = DEFAULT_FOLDER): Promise<void> {
  if (!existsSync(join(folder, 'index.html'))) {
    app.log.warn(`There is no web app in ${folder}. Only the API is running.`);
    return;
  }
  const pages = readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.html'));

  const findPage = (path: string): string | undefined => {
    const parts = path.split('/').filter(Boolean);
    const exact = [`${parts.join('/')}.html`, [...parts, 'index.html'].join('/')];
    return (
      pages.find((page) => exact.includes(page)) ??
      pages.find((page) => {
        const names = page.slice(0, -'.html'.length).split('/');
        return names.length === parts.length && names.every((name, i) => name === parts[i] || /^\[\w+\]$/.test(name));
      })
    );
  };

  await app.register(fastifyStatic, {
    root: folder,
    dotfiles: 'ignore',
    cacheControl: false,
    setHeaders(reply, path) {
      // These files get a new name whenever they change. The rest is checked on every visit.
      const neverChanges = /[\\/](_expo[\\/]static|assets)[\\/]/.test(path.slice(folder.length));
      reply.header('cache-control', neverChanges ? 'public, max-age=31536000, immutable' : 'no-cache');
    },
  });
  app.setNotFoundHandler((request, reply) => {
    if (/^\/api(\/|\?|$)/.test(request.url)) return reply.code(404).send({ message: 'Not found.' });
    const page = ['GET', 'HEAD'].includes(request.method) ? findPage(request.url.split('?')[0]) : undefined;
    if (page) return reply.sendFile(page);
    return reply.code(404).sendFile('+not-found.html');
  });
}
