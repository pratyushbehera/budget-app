import { useIsNight } from "../hooks/useIsNight";

export function Landscape(){
  const night = useIsNight();
  return <svg className="art" viewBox="0 0 340 166" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="disc" x2="0" y2="1"><stop stopColor={night ? "#fbfdf4" : "#ffedbb"}/><stop offset="1" stopColor={night ? "#b9d3cf" : "#d99c5c"}/></linearGradient></defs>
    {night ? <g data-sky="moon">
      <path d="M277 30A21 21 0 1 0 291 57A17 17 0 0 1 277 30Z" fill="url(#disc)"/>
      {[[228,28,1.1],[246,62,.8],[306,24,1],[322,48,.7],[205,50,.7]].map(([x,y,r])=><circle key={x} cx={x} cy={y} r={r} fill="#e6f5ee" fillOpacity=".75"/>)}
    </g> : <circle data-sky="sun" cx="270" cy="50" r="21" fill="url(#disc)"/>}
    {[0,1,2].map((k)=><g key={k}>
      {Array.from({ length:25 },(_,i)=><path key={i} d={`M-5 ${98+i*1.7} Q80 ${125+i*2} 155 ${91+i*2} T250 ${[71,95,84][k]+i*1.7} Q300 ${[35,100,73][k]+i*2} 350 ${[61,28,91][k]+i*2} V170 H-5Z`}
        stroke={["#88ccac","#83d7b7","#47ae90"][k]} strokeWidth=".65" strokeOpacity=".5" fill={["#205448","#143e36","#10312e"][k]}/>)}
    </g>)}
  </svg>;
}
