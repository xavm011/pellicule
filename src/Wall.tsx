import {useEffect,useState} from 'react'
import {Invitation} from './Invitation'
import type {Shot} from './api'
import './wall.css'

export function Wall({name,shots,failed,close}:{name:string,shots?:Shot[],failed:boolean,close:()=>void}){
  const photos=shots?.filter(s=>!s.hidden)??[]
  const [path,select]=useState('')
  const [paused,pause]=useState(false)
  const [broken,setBroken]=useState('')
  const index=Math.max(0,photos.findIndex(s=>s.path===path))
  const current=photos[index]
  const newest=photos[0]?.path
  const next=photos[(index+1)%photos.length]?.path
  function leave(){
    if(document.fullscreenElement) void document.exitFullscreen().catch(()=>{})
    close()
  }
  useEffect(()=>{if(newest && !paused) select(newest)},[newest])
  useEffect(()=>{
    if(paused || !next || current?.path===next) return
    const id=setTimeout(()=>select(next),6000)
    return ()=>clearTimeout(id)
  },[current?.path,next,paused])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.key==='Escape') leave()
      if(e.key==='ArrowRight' && next) select(next)
      if(e.key==='ArrowLeft' && photos.length) select(photos[(index+photos.length-1)%photos.length].path)
    }
    function fullscreen(){if(!document.fullscreenElement) close()}
    window.addEventListener('keydown',key)
    document.addEventListener('fullscreenchange',fullscreen)
    return ()=>{window.removeEventListener('keydown',key);document.removeEventListener('fullscreenchange',fullscreen)}
  })
  return <div className="wall">
    <div className="stage">
      {current && broken!==current.signedUrl ?
        <img key={current.path} src={current.signedUrl} alt={'Photo '+(index+1)} onError={()=>setBroken(current.signedUrl)}/> :
        <div>{failed?'Reconnexion en cours…':!shots?'Chargement…':current?'Photo indisponible':'À vous de jouer !'}</div>}
    </div>
    <div className="rail">
      <div className="caption"><small>● Pellicule / {String(index+(current?1:0)).padStart(2,'0')} sur {photos.length}</small><strong>{name}</strong></div>
      <div className="scan"><Invitation inline name={name}/>Scannez pour ajouter vos photos</div>
      <div className="controls">
        <button onClick={()=>pause(!paused)}>{paused?'Reprendre':'Pause'}</button>
        <button onClick={leave}>Quitter</button>
      </div>
    </div>
  </div>
}
