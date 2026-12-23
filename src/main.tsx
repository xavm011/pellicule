import {Invitation} from './Invitation'
import {useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {db,create,join,moderate,gallery,upload,register,type Party,type Shot} from './api'
import './style.css'
import {Wall} from './Wall'

const initial = location.hash.slice(1)
window.addEventListener("hashchange",()=>location.reload())
const today = new Date()
const localDay = new Date(+today-today.getTimezoneOffset()*60000).toISOString().slice(0,10)
const message = (e:unknown)=> e instanceof Error ? e.message : 'Erreur de connexion.'

function App(){
  const [token,setToken]=useState(initial)
  const [joining,setJoining]=useState(false)
  const [access,setAccess]=useState<{code:string,expires_at:string}>()
  const [preview,setPreview]=useState('')
  const [wall,setWall]=useState(false)
  const [syncError,setSyncError]=useState('')
  const [party,setParty]=useState<Party>()
  const [busy,setBusy]=useState(!!token && !!db)
  const [error,setError]=useState('')
  const [copied,setCopied]=useState(false)
  const [shots,setShots]=useState<Shot[]>()
  const [ready,setReady]=useState(false)
  const [showHidden,setShowHidden]=useState(false)
  const visible=shots?.filter(s=>s.hidden===showHidden)
  const selected=visible?.find(s=>s.path===preview)
  const [pending,setPending]=useState('')
  const [refresh,setRefresh]=useState(0)
  async function run(action:()=>Promise<void>){
    setBusy(true)
    setError('')
    try { await action() } catch(e){ setError(message(e)) } finally { setBusy(false) }
  }
  useEffect(()=>{
    if(token && db) void run(async()=>setParty(await join(token)))
  },[])
  useEffect(()=>{
    if(!party) return
    let active=true
    let timer:number
    async function load(){
      try {
        const list=await gallery(party!.id)
        if(active){setSyncError('');setShots(list.shots);setReady(list.ready)}
      } catch(e){if(active){setShots(undefined);setSyncError(message(e))}}
      if(active) timer=window.setTimeout(load,wall?4000:8000)
    }
    void load()
    return ()=>{active=false;clearTimeout(timer)}
  },[party,refresh,wall])
  async function publish(file?:File){
    if(!party) return
    const path=file ? await upload(party.id,file) : pending
    setPending(path)
    await register(party.id,path)
    setPending('')
    setRefresh(n=>n+1)
  }

  if(wall && party) return <Wall name={party.name} shots={shots} failed={!!syncError} close={()=>setWall(false)}/>
  return <>
    <header><a href="./"><i/>Pellicule</a><small>35 MM　 /　 PARIS</small></header>
    <main>
    {!token ? <section>
      <aside aria-hidden="true"><img src="/instant.svg" alt=""/><small>01　 /　 PELLICULE</small><em>Les yeux de vos invités.</em></aside>
      <form onSubmit={e=>{
        e.preventDefault()
        const fields=new FormData(e.currentTarget)
        void run(async()=>{
          if(joining){
            const entry=String(fields.get('code')).replace(/[\s-]/g,'').toUpperCase()
            if(!/^[A-HJ-NP-Z2-9]{6}$/.test(entry)) throw Error('Entrez les 6 caractères du code, sans I, O, 0 ni 1.')
            const album=await join(entry)
            history.pushState(null,'','./#'+entry)
            setToken(entry)
            setParty(album)
            return
          }
          const link=await create(String(fields.get('title')).trim(),String(fields.get('day')))
          history.pushState(null,"",'./#'+link)
          location.reload()
        })
      }}>
        <div className="modes">
          {[false,true].map(mode=><button type="button" key={String(mode)} disabled={busy} aria-pressed={joining===mode}
            onClick={()=>{setJoining(mode);setError('')}}>{mode?'Rejoindre une soirée':'Créer une soirée'}</button>)}
        </div>
        {joining ? <>
          <h1>Entrez dans<br/><em>la soirée.</em></h1>
          <p>Demandez le code à l’organisateur ou scannez son QR code avec votre téléphone.</p>
          <label>Code de la soirée<input className="entry" name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="ABC234" required maxLength={14}/></label>
          <button disabled={!db||busy}>{busy?'Connexion…':'Rejoindre la soirée'} <span>→</span></button>
        </> : <>
        <h1>Votre soirée,<br/><em>à plusieurs.</em></h1>
        <p>Un QR code, un album partagé. Chacun peut ajouter ses photos sans installer d’application.</p>
        <label>Nom de la soirée<input name="title" placeholder="Ex. Les 30 ans de Camille" required maxLength={80} pattern=".*\S.*"/></label>
        <label>Date<input type="date" name="day" required defaultValue={localDay}/></label>
        <button disabled={!db||busy}>{busy?'Création…':'Créer ma soirée'} <span>→</span></button>
        </>}
        {error && <div role="alert">{error}</div>}
      </form>
    </section> : party ? <>
      <small>{new Date(party.event_date+'T12:00:00').toLocaleDateString('fr-FR',{dateStyle:'long'})}</small>
      <h1>{party.name}</h1>
      <div className="actions">
        {pending ? <button disabled={busy} onClick={()=>run(()=>publish())}>Finaliser l’ajout</button> :
        <label className="add">{busy?'Envoi…':'＋ Ajouter une photo'}<input type="file" disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={e=>{
          const file=e.target.files?.[0]
          e.target.value=''
          if(file) void run(()=>publish(file))
        }}/></label>}
        <Invitation name={party.name}/>
        <button className="copy" onClick={()=>{
          setWall(true)
          document.documentElement.requestFullscreen?.().catch(()=>{})
        }}>Mur photo ↗</button>
        <button className="copy" onClick={()=>!navigator.clipboard ? setError("Copiez l’adresse dans votre navigateur.") : navigator.clipboard.writeText(location.href).then(()=>setCopied(true)).catch(()=>setError('Copiez l’adresse dans votre navigateur.'))}>{copied?'Lien copié ✓':'Copier le lien'}</button>
      </div>
      <p>JPEG, PNG ou WebP · 5 Mo maximum</p>
      {party.organizer && <div className="manager">
        <small>Organisateur</small>
        <button className="copy" disabled={busy} onClick={()=>run(async()=>{
          const {data,error}=await db!.rpc('show_party_code',{eid:party.id})
          if(error || !data) throw Error('Code indisponible. Vérifiez la migration 003 ou utilisez le QR code.')
          setAccess(data)
        })}>{access?'Actualiser le code':'Afficher le code'}</button>
        {ready ? <button className="copy" aria-pressed={showHidden} onClick={()=>setShowHidden(!showHidden)}>
          {showHidden?'Voir la galerie':'Photos masquées ('+(shots?.filter(s=>s.hidden).length??0)+')'}
        </button> : shots && <span>Modération en attente de la migration 002</span>}
      </div>}
      {access && <div className="access"><b>{access.code}</b> Valable jusqu’au {new Date(access.expires_at).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}
        <button className="copy" onClick={()=>setAccess(undefined)}>Masquer le code</button></div>}
      <h2>{showHidden?'Photos masquées':'Galerie'} {visible && <small>{visible.length}</small>}</h2>
      {!visible ? !error && 'Chargement…' : visible.length ? <div className="grid">
        {visible.map((s,i)=><figure key={s.path}>
          <button className="frame" onClick={()=>setPreview(s.path)} aria-label={'Agrandir la photo '+(i+1)}>
            <img loading="lazy" src={s.signedUrl} alt=""/>
            <small>{String(i+1).padStart(2,'0')}</small>
          </button>
          {party.organizer && ready && <button className="moderate" disabled={busy} onClick={()=>run(async()=>{
            await moderate(s.path,!s.hidden)
            setShots(old=>old?.map(item=>item.path===s.path?{...item,hidden:!s.hidden}:item))
            setRefresh(n=>n+1)
          })}>{s.hidden?'Restaurer':'Masquer'}</button>}
        </figure>)}
      </div> : <p className="empty">{showHidden?'Aucune photo masquée.':'À vous de prendre la première photo.'}</p>}
      {selected && <dialog className="viewer" ref={d=>{if(d && !d.open)d.showModal()}} onClose={()=>setPreview('')} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}>
        <img src={selected.signedUrl} alt="Photo agrandie"/>
        <button onClick={e=>e.currentTarget.closest('dialog')?.close()}>Fermer ×</button>
      </dialog>}
    </> : busy && <p>Ouverture de la soirée…</p>}
    {syncError && <p role="status">{syncError} Nouvelle tentative automatique…</p>}
    {!db && <p role="status">Connexion à configurer dans .env.local avant de continuer.</p>}
    {token && error && <div role="alert">{error} {!pending && <button className="copy" onClick={()=>party ? (setError(''),setRefresh(n=>n+1)) : location.reload()}>Réessayer</button>} {!party && <a className="home" href="./">Retour à l’accueil</a>}</div>}
    </main>
  </>
}
createRoot(document.getElementById('root')!).render(<App/>)
