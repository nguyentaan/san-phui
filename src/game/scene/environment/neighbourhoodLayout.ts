import { random } from './Turf'

export type Block = { x: number; z: number; w: number; d: number; h: number; turn: number; style: number }
export type RoadRect = { x: number; z: number; w: number; d: number }

/** A complete four-sided access loop. Buildings sit outside its reserved right-of-way. */
export function streetLoop(street: boolean, edge: number, halfW: number) {
  const x = edge + (street ? 9.8 : 11.8)
  const near = halfW + 9.6
  // The back road runs BEHIND the shops/old house row, not through their fronts.
  const far = street ? -28.6 : -34.9
  const width = 6.5, r = width / 2
  const sideDepth = near - far - width
  const roads: RoadRect[] = [
    {x:0,z:near,w:2*x+width,d:width},
    {x:0,z:far,w:2*x+width,d:width},
    {x:-x,z:(near+far)/2,w:width,d:sideDepth},
    {x:x,z:(near+far)/2,w:width,d:sideDepth},
  ]
  return {x,near,far,width,r,sideDepth,roads}
}

// Keep the heritage street inside the loop, with a real opening for both side streets.
export function retainFrontHouse(street:boolean,x:number) {
  return street ? Math.abs(x)>=14 && Math.abs(x)<=22 : Math.abs(x)<29
}
export function retainBackHouse(street:boolean,x:number) {
  return !street && Math.abs(x)<23
}

/** An intentional neighbourhood: low garden district or mixed market blocks;
 * foreground homes set back from the road; simple hazy skyline behind them. */
export function neighbourhoodBlocks(street: boolean, edge:number, halfW:number): Block[] {
  const blocks: Block[] = []
  const next = random(street ? 38 : 23)
  const row=(count:number,step:number,x:number,z:number,turn:number,high:boolean,distant=false,mix=false)=>{
    for(let i=0;i<count;i++){
      const t=(i-(count-1)/2)*step
      const w=distant?step:step-.8-next()*1.05
      const tall=high&&(!mix||i%3!==1)
      const stepHeight=Math.floor(next()*4)
      const h=distant?(street?6.4:4.8)+stepHeight*1.45:tall?9.2+stepHeight*2.1:4.8+Math.min(stepHeight,2)*2.2
      const depth=5.5+next()*1.8
      const setback=distant?0:next()*.45
      blocks.push({x:x+Math.cos(turn)*t-Math.sin(turn)*setback,z:z-Math.sin(turn)*t-Math.cos(turn)*setback,
        w,d:depth,h,turn,style:(distant?8:tall?4:0)+(i+(turn!==0?1:0))%4})
    }
  }
  // The rear district faces the service road with space for its pavement.
  row(street?9:9,8.6,0,street?-37.5:-43.8,0,street,false,true)
  for(const side of [-1,1]){
    // Leave breathing room at the two ends. These are residential blocks, not copies of the shops.
    row(5,7.1,side*(edge+(street?18.5:20.5)),3,-side*Math.PI/2,street,false,true)
  }
  row(10,8.2,0,halfW+20.5,Math.PI,street,false,true)
  // Distant silhouettes only; no shops or signage. They provide atmospheric depth
  // beyond the actual district without piling props around the pitch.
  const far=58
  row(10,12.3,0,-far,0,street,true,true)
  row(10,12.3,0,far,Math.PI,street,true,true)
  for(const side of [-1,1]) row(9,12.3,side*far,0,-side*Math.PI/2,street,true,true)
  return blocks
}
