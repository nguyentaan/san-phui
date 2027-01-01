import './tetLobby.css'

/** Original goat mascot drawn as an inked vector, not a bitmap or web font icon. */
export function TetGoat() {
  return (
    <svg className="tet-goat" viewBox="0 0 128 128" aria-hidden="true" focusable="false">
      <circle cx="64" cy="64" r="59" fill="#8e2726" stroke="#361d22" strokeWidth="4" />
      <circle cx="64" cy="64" r="53" fill="none" stroke="#f9ce75" strokeWidth="2" strokeDasharray="3 5"/>
      <g stroke="#402820" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        {/* Ao dai and scarf */}
        <path d="M34 117 Q33 87 45 78 L83 78 Q95 87 95 117Z" fill="#d44837"/>
        <path d="M65 84 L65 117 M54 93 L75 93" stroke="#f9d17f" fill="none"/>
        <path d="M46 111 Q60 101 80 111 L80 118 L46 118Z" fill="#f3b94f" strokeWidth="2"/>
        {/* Curved horns and ears */}
        <path d="M45 42 Q19 30 33 8 Q38 25 54 28Z" fill="#be8756"/>
        <path d="M83 42 Q109 30 95 8 Q90 25 74 28Z" fill="#be8756"/>
        <path d="M36 39 Q15 28 12 47 Q17 59 35 56 M92 39 Q113 28 116 47 Q111 59 93 56" fill="#f1d8bd"/>
        <path d="M18 44 L31 49 M110 44 L97 49" stroke="#ca907b" strokeWidth="3"/>
        <path d="M36 36 Q48 25 64 28 Q81 25 92 37 L94 65 Q92 84 64 88 Q35 84 34 65Z" fill="#fff1d5"/>
        <path d="M34 42 Q51 28 57 42 Q62 32 73 40 Q83 33 94 42 L91 31 Q78 22 65 25 Q47 21 36 33Z" fill="#f7dba8"/>
        <path d="M46 60 Q50 54 55 60 M73 60 Q78 54 82 60" fill="none"/>
        <path d="M43 69 L51 70 M77 70 L85 69" stroke="#d58d77" strokeWidth="3"/>
        <path d="M58 66 Q64 63 70 66 L64 71Z" fill="#ad7162" strokeWidth="2"/>
        <path d="M64 71 Q56 76 53 71 M64 71 Q72 76 75 71" fill="none" strokeWidth="2.5"/>
        <path d="M58 84 L64 97 L71 84" fill="#fff1d5"/>
        <path d="M39 83 Q63 92 88 82 L87 92 Q62 103 39 92Z" fill="#edb34d"/>
      </g>
      <path d="M13 77 L16 84 23 87 16 90 13 97 10 90 3 87 10 84Z M115 73 L117 79 123 81 117 83 115 89 113 83 107 81 113 79Z" fill="#f9ce75"/>
    </svg>
  )
}

export function TetBadge() {
  return (
    <div className="tet-badge">
      <TetGoat />
      <span className="tet-badge-copy"><small>MÙA XUÂN SÂN PHỦI</small><strong>Tết Đinh Mùi</strong><span>2027 · ĐÁ KHAI XUÂN</span></span>
    </div>
  )
}

/** Lantern garlands drawn in one SVG behind all controls. No extra canvas/GL renderer in the lobby. */
export function TetBackdrop() {
  const lanterns = [[28, 58, 1.22], [118, 53, .78], [1204, 43, .78], [1300, 70, 1.3]]
  return (
    <svg className="tet-backdrop" viewBox="0 0 1320 800" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
      <defs>
        <g id="tet-lobby-lantern" stroke="#71332b" strokeWidth="2.4" strokeLinejoin="round">
          <path d="M0 -22 V-8" stroke="#d7a457" strokeWidth="3"/>
          <rect x="-12" y="-9" width="24" height="7" rx="2" fill="#f5c968"/>
          <ellipse cx="0" cy="19" rx="29" ry="23" fill="#bd3b37"/>
          <ellipse cx="0" cy="19" rx="18" ry="22" fill="#d84f3e" stroke="#ed9b56" strokeWidth="1.5"/>
          <path d="M0 -3 Q-12 19 0 41 Q12 19 0 -3" fill="#ed7850" stroke="#f6bb65" strokeWidth="1.4"/>
          <rect x="-12" y="41" width="24" height="6" rx="2" fill="#f5c968"/>
          <path d="M0 47 V62 M-4 62 V75 M0 62 V79 M4 62 V75" stroke="#e4b253" strokeWidth="2.5" strokeLinecap="round"/>
          <path d="M0 11 L7 19 0 27 -7 19Z" fill="#ffdb87" strokeWidth="1.4"/>
        </g>
        <g id="tet-lobby-flower" fill="#f7ca5f" stroke="#94572c" strokeWidth="1.4">
          {Array.from({length:5}, (_, i) => <ellipse key={i} cx="0" cy="-7" rx="5.2" ry="9" transform={`rotate(${i * 72})`}/>)}
          <circle r="3.2" fill="#d98335"/>
        </g>
      </defs>
      <g fill="none" stroke="#6e392b" strokeWidth="3.5" opacity=".92">
        <path d="M-35 20 Q72 73 152 14 M1165 9 Q1250 77 1360 27"/>
      </g>
      <g className="tet-lanterns">
        {lanterns.map(([x,y,s],i) => <use key={i} href="#tet-lobby-lantern" transform={`translate(${x} ${y}) scale(${s})`} />)}
      </g>
      <g stroke="#69452c" strokeWidth="6" strokeLinecap="round" fill="none" opacity=".97">
        <path d="M-15 765 Q70 650 139 590 Q71 606 52 558 M62 660 Q123 663 180 638 M92 626 Q99 572 118 542 M1330 770 Q1268 678 1192 598 Q1262 606 1289 554 M1261 665 Q1190 660 1159 638 M1228 631 Q1220 576 1199 550"/>
      </g>
      {[ [52,558],[118,542],[139,590],[180,638],[82,623],[126,649],[22,720],[1289,554],[1199,550],[1192,598],[1159,638],[1237,624],[1188,653],[1305,724] ].map(([x,y],i)=><use key={i} href="#tet-lobby-flower" transform={`translate(${x} ${y}) scale(${i % 2 ? 1.05 : .84})`} />)}
    </svg>
  )
}
