import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const db = url && key ? createClient(url, key, {auth:{detectSessionInUrl:false}}) : null
export type Party = { id:string, name:string, event_date:string, organizer:boolean }
export type Shot = { path:string, signedUrl:string, hidden:boolean }

async function identify(){
  if(!db) throw Error('Configuration Supabase manquante.')
  const session = await db.auth.getSession()
  if(session.error) throw session.error
  if(session.data.session) return session.data.session.user.id
  const {data,error} = await db.auth.signInAnonymously()
  if(error || !data.user) throw Error('Connexion impossible. Vérifiez le réseau et la connexion anonyme dans Supabase.')
  return data.user.id
}

export async function create(title:string,day:string){
  await identify()
  const {data,error} = await db!.rpc('create_party',{title,day})
  if(error || !data) throw Error('Création impossible. Vérifiez la migration SQL et la connexion.')
  return data as string
}

export async function join(token:string):Promise<Party>{
  const short=/^[A-HJ-NP-Z2-9]{6}$/.test(token)
  if(!short && !/^[a-f0-9]{64}$/.test(token)) throw Error('Lien incomplet ou invalide.')
  const uid=await identify()
  const result = short ? await db!.rpc('join_by_code',{entry:token}) : await db!.rpc('join_party',{token})
  if(short && result.error) throw Error('Accès par code indisponible. Utilisez le QR code ou le lien de la soirée.')
  if(result.data==='limited') throw Error('Trop de tentatives. Réessayez dans 5 minutes ou utilisez le QR code.')
  if(result.data==='invalid') throw Error('Code invalide ou expiré. Vérifiez le code auprès de l’organisateur.')
  if(result.error) throw Error(result.error.code==='42501'?'Invitation invalide ou révoquée.':'Impossible de vérifier l’invitation.')
  const {data,error} = await db!.from('events').select('id,name,event_date,owner_id').eq('id',result.data).single()
  if(error || !data) throw Error('Soirée inaccessible.')
  return {...data,organizer:data.owner_id===uid}
}

const bucket = db?.storage.from('pellicule')
export async function moderate(path:string, hide:boolean){
  const {error}=await db!.rpc('set_photo_hidden',{photo_path:path,hide})
  if(error) throw Error(error.code==='42501'?'Seul l’organisateur peut gérer cette photo.':'Modification impossible. Vérifiez la migration 002 et la connexion.')
}

const cache = new Map<string,{url:string,expires:number}>()
export async function gallery(id:string):Promise<{shots:Shot[],ready:boolean}>{
  const result=await db!.from('photos').select('path,hidden').eq('event_id',id).order('created_at',{ascending:false})
  const ready=result.error?.code!=='42703'
  // Preserve uploads and reads until the SQL migration is installed.
  const {data,error}=ready ? result : await db!.from('photos').select('path').eq('event_id',id).order('created_at',{ascending:false})
  if(error) throw Error('Impossible de charger la galerie.')
  const now=Date.now()
  const paths=new Set(data.map(row=>String(row.path)))
  for(const path of cache.keys()) if(!paths.has(path)) cache.delete(path)
  const missing=[...paths].filter(path=>(cache.get(path)?.expires??0)<=now)
  if(missing.length){
    const signed=await bucket!.createSignedUrls(missing,90)
    if(signed.error || signed.data.some(item=>!item.signedUrl)) throw Error('Impossible de lire les photos privées.')
    signed.data.forEach((item,i)=>cache.set(missing[i],{url:item.signedUrl!,expires:now+60000}))
  }
  return {ready,shots:data.map(row=>({path:row.path,hidden:'hidden' in row && row.hidden===true,signedUrl:cache.get(row.path)!.url}))}
}

export async function upload(id:string,file:File){
  const ext = new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp']]).get(file.type)
  if(!ext || !file.size || file.size>5242880) throw Error('Choisissez une image JPEG, PNG ou WebP de 5 Mo maximum.')
  const img = new Image()
  img.src=URL.createObjectURL(file)
  try { await img.decode() } catch { throw Error('Image illisible.') } finally { URL.revokeObjectURL(img.src) }
  const path = id+'/'+await identify()+'/'+Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,"0")).join("")+'.'+ext
  const {error} = await bucket!.upload(path,file,{contentType:file.type,upsert:false})
  if(error) throw Error('Échec de l’envoi. Vérifiez la connexion et le stockage.')
  return path
}

export async function register(event_id:string,path:string){
  const {error} = await db!.from('photos').insert({event_id,path})
  if(error && error.code!=='23505') throw Error('Photo transférée. Réessayez de l’ajouter à la galerie.')
}
