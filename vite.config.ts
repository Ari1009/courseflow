import react from '@vitejs/plugin-react-swc';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Runs the server code during `npm run dev`. On Vercel, api/index.ts does this. */
const api = (): Plugin => ({
  name: 'api',
  configureServer(server) {
    Object.assign(process.env, loadEnv('', process.cwd(), ''));
    server.middlewares.use('/api', async (req, res) => {
      const { handle } = await server.ssrLoadModule('/server/app.ts');
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const answer: Response = await handle(new Request(`http://localhost/api${req.url}`, {
        method: req.method, headers: req.headers as Record<string, string>, body: chunks.length ? Buffer.concat(chunks) : undefined,
      }));
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      res.end(await answer.text());
    });
  },
});

export default defineConfig({
  server: { port: 8080 },
  plugins: [react(), api()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
});
