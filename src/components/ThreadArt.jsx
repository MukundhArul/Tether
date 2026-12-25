// Two bundles of fine threads share a crossing, with each curve offset independently.
const curves = Array.from({ length: 86 }, (_, i) => i / 85);

export default function ThreadArt() {
  return (
    <svg className="thread-art" viewBox="0 0 720 620" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="silk" x1="0" y1="0" x2="1" y2=".3">
          <stop stopColor="#7754f7"/><stop offset=".42" stopColor="#b2a7ff"/>
          <stop offset=".68" stopColor="#f8daee"/><stop offset="1" stopColor="#ff816c"/>
        </linearGradient>
        <linearGradient id="warp">
          <stop stopColor="#d598ff"/><stop offset=".46" stopColor="#8252ff"/>
          <stop offset=".82" stopColor="#a2afff"/><stop offset="1" stopColor="#bca3ff"/>
        </linearGradient>
      </defs>
      <g stroke="url(#warp)" strokeWidth="1.2" opacity=".77">
        {curves.map(t => <path key={t} d={`M-40 ${110+t*235} C240 ${60+t*530} 420 ${740-t*380} 780 ${210+t*230}`}/>)}
      </g>
      <g stroke="url(#silk)" strokeWidth="1.2">
        {curves.map(t => <path key={t} d={`M-30 ${520-t*180} C220 ${630-t*260} 365 ${-200+t*760} 760 ${170+t*220}`}/>)}
      </g>
    </svg>
  );
}
