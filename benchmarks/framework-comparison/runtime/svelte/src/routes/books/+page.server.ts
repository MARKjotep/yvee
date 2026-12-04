import { error } from '@sveltejs/kit'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = ({ url }) => {
  if (url.searchParams.has('deny')) error(403, 'Sign in required')
  return {}
}
