import {useMemo,useRef} from 'react'
import QRCode from './vendor/qr.js'

export function Invitation({name,inline=false}:{name:string,inline?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const url=location.origin+location.pathname+location.hash
  const {size,path}=useMemo(()=>{
    const code=new QRCode(0,0) // auto version, correction M
    code.addData(url)
    code.make()
    const path=code.modules.map((row,y)=>row.map((dark,x)=>
      dark ? 'M'+(x+4)+' '+(y+4)+'h1v1h-1z' : '').join('')).join('')
    return {size:code.modules.length+8,path}
  },[url])
  const qr=<svg role="img" aria-label="QR code de la soirée" shapeRendering="crispEdges" viewBox={'0 0 '+size+' '+size}>
          <rect width={size} height={size} fill="white"/><path fill="black" d={path}/>
        </svg>
  if(inline) return qr
  return <>
    <button className="qrButton" onClick={()=>dialog.current?.showModal()}>QR code</button>
    <dialog ref={dialog} aria-labelledby="invite" onClick={e=>{if(e.target===e.currentTarget) dialog.current?.close()}}>
      <article>
        <small>INVITATION PRIVÉE</small>
        <h2 id="invite">{name}</h2>
        {qr}
        <p>{local?'Aperçu local. Ouvrez la soirée sur Vercel pour inviter depuis un téléphone.':'Scannez pour rejoindre l’album et ajouter vos photos.'}</p>
        <button onClick={()=>dialog.current?.close()}>Fermer</button>
      </article>
    </dialog>
  </>
}
