import { handleEdgeRequest, type CloudflareEnv } from "../src/worker";

export const onRequest = async (context: {
  request: Request;
  env: CloudflareEnv;
  next: () => Promise<Response>;
}): Promise<Response> => {
  const edgeResponse = await handleEdgeRequest(context.request, context.env);
  if (edgeResponse) return edgeResponse;
  return context.next();
};
