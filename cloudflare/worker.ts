import { EdgeEnv } from './cloudflare-types';
import { handleEdgeApiRequest } from './edge-api';
import { runScheduledCleanup } from './d1-store';
export { ZodiacCollabRoomDO } from './collab-room-do';

export default {
  async fetch(request: Request, env: EdgeEnv): Promise<Response> {
    const apiResponse = await handleEdgeApiRequest(request, env);
    if (apiResponse) {
      return apiResponse;
    }

    if (env.ASSETS) {
      const url = new URL(request.url);
      if (url.pathname.startsWith('/zodiak/')) {
        const rewritten = new URL(url.toString());
        rewritten.pathname = url.pathname.slice('/zodiak'.length) || '/';
        const assetRes = await env.ASSETS.fetch(new Request(rewritten.toString(), request));
        if (assetRes.status !== 404) return assetRes;
        const fallback = new URL(url.toString());
        fallback.pathname = '/index.html';
        return env.ASSETS.fetch(new Request(fallback.toString(), request));
      }
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },

  async scheduled(_controller: unknown, env: EdgeEnv): Promise<void> {
    await runScheduledCleanup(env);
  },
};
