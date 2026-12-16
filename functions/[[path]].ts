import { EdgeEnv } from '../cloudflare/cloudflare-types';
import { handleEdgeApiRequest } from '../cloudflare/edge-api';

interface PagesContextLike {
  request: Request;
  env: EdgeEnv;
  next: () => Promise<Response>;
}

export async function onRequest(context: PagesContextLike): Promise<Response> {
  const apiRes = await handleEdgeApiRequest(context.request, context.env);
  if (apiRes) {
    return apiRes;
  }
  return context.next();
}
