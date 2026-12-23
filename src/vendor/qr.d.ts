export default class QRCode {
  constructor(version:number, correction:number)
  addData(url:string):void
  make():void
  modules:boolean[][]
}
