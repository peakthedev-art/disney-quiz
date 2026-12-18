import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * En local (npm run dev), sert /api/signature comme le fait Vercel en production,
 * avec la clé lue dans le fichier .env (CLE_SIGNATURE).
 */
function apiLocale(cle: string | undefined): Plugin {
  return {
    name: 'api-locale',
    configureServer(serveur: ViteDevServer) {
      serveur.middlewares.use('/api/signature', async (requete, res) => {
        // Types Node absents du projet : on décrit juste ce qui sert ici
        const req = requete as unknown as { method?: string } & AsyncIterable<string>;
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        let texte = '';
        (requete as unknown as { setEncoding(e: string): void }).setEncoding('utf8');
        for await (const morceau of req) texte += morceau;
        const api = await serveur.ssrLoadModule('/api/signature.ts');
        const reponse: Response = await api.POST(new Request('http://localhost/api/signature', { method: 'POST', body: texte }), cle);
        res.statusCode = reponse.status;
        reponse.headers.forEach((valeur, nom) => res.setHeader(nom, valeur));
        res.end(await reponse.text());
      });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), apiLocale(loadEnv(mode, '.', '').CLE_SIGNATURE)],
  server: { port: 8000 },
}));
