// Two bundles of fine threads share a crossing, with each curve offset independently.
const curves = Array.from({ length: 86 }, (_, i) => i / 85);

export default function ThreadArt() {
  return (
    <svg className="thread-art" viewBox="0 0 720 620" fill="none" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="silk" x1="0" y1="0" x2="1" y2=".3">
          <stop stopColor="#298f7a"/><stop offset=".42" stopColor="#b6f3cc"/>
          <stop offset=".68" stopColor="#d2f57c"/><stop offset="1" stopColor="#f9ca8e"/>
        </linearGradient>
        <linearGradient id="warp">
          <stop stopColor="#75bfaf"/><stop offset=".46" stopColor="#28a081"/>
          <stop offset=".82" stopColor="#9bebc4"/><stop offset="1" stopColor="#e7fbb1"/>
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
