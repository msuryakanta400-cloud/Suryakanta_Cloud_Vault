// Single Pages Function that serves every /api/* request.
import { handle } from '../../server/router.js';
export const onRequest = (context) => handle(context.request, context.env);
