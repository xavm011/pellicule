import {loadEnv} from 'vite'
export default ({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  for (const [name,value] of Object.entries(env)) {
    if (!value) continue
    if (name==='VITE_SUPABASE_URL' && /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(value)) continue
    if (name==='VITE_SUPABASE_PUBLISHABLE_KEY' && /^sb_publishable_[\w-]+$/.test(value)) continue
    throw Error('Configuration VITE_ refusée. Vérifiez .env.example et utilisez la clé Publishable.')
  }
  return {}
}
