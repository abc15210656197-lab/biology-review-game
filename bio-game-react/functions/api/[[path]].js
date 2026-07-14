import { handleApiRequest } from '../../server/app.js'

export function onRequest(context) {
  return handleApiRequest(context.request, context.env, context)
}
