import { useId } from "react";

/**
 * Drawn clothes for the home page: no photos to license, and they stay sharp at any size.
 * Every garment shares a 240 × 300 frame with the hanger hook at the top centre, so they line up on a rail.
 */
export type GarmentKind = "fleece" | "jacket" | "jumper" | "rugby" | "jeans";

const BODY = "M97 47C84 55 66 60 52 69C38 80 28 128 14 194L45 203C51 176 56 154 63 134L60 258Q120 269 180 258L177 134C184 154 189 176 195 203L226 194C212 128 202 80 188 69C174 60 156 55 143 47Q120 62 97 47Z";
/** Soft creases at the armpits, elbows and waist: what makes a flat shape read as cloth. */
const Folds = ({ o = 0.16 }: { o?: number }) => (
  <g fill="none" stroke="#000" strokeOpacity={o} strokeWidth="2.4" strokeLinecap="round">
    <path d="M63 134C66 116 66 102 61 88" /><path d="M177 134C174 116 174 102 179 88" />
    <path d="M36 138Q45 144 53 141" /><path d="M204 138Q195 144 187 141" />
    <path d="M66 214Q76 226 72 246" /><path d="M174 206Q163 222 168 246" /><path d="M71 150Q82 158 88 154" />
  </g>
);
const Shade = () => <path d="M150 60C158 120 154 200 146 262Q164 261 180 258L177 134C184 154 189 176 195 203L226 194C212 128 202 80 188 69C178 63 164 58 150 51Z" fill="#000" fillOpacity=".09" />;

const Hanger = () => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M120 40V27c0-6 9-7 9-15a9 9 0 0 0-18-1" stroke="#c9d2d6" strokeWidth="3.4" />
    <path d="M58 72L120 38L182 72" stroke="#c08a52" strokeWidth="8" />
  </g>
);

function Fleece() {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <defs><pattern id={id} width="9" height="9" patternUnits="userSpaceOnUse"><path d="M1 3q2-2 4 0M5 7.500q2-2 4 0" stroke="#fff" strokeOpacity=".13" strokeWidth="1.3" fill="none" /></pattern></defs>
      <path d={BODY} fill="#6b45b8" /><path d={BODY} fill={`url(#${id})`} /><Shade />
      <path d="M14 194L45 203L43 213L11 204ZM226 194L195 203L197 213L229 204ZM60 250Q120 261 180 250L180 260Q120 271 60 260Z" fill="#f08a3c" />
      <path d="M95 49Q92 32 99 27Q120 35 141 27Q148 32 145 49Q120 65 95 49Z" fill="#5e3aa6" />
      <path d="M99 27Q120 35 141 27Q138 40 120 41Q102 40 99 27Z" fill="#3d2475" />
      <path d="M112 40H128V116H112Z" fill="#f08a3c" />
      {[50, 69, 88, 107].map((y) => <g key={y}><circle cx="120" cy={y} r="3.6" fill="#e9eef0" /><circle cx="120" cy={y} r="1.5" fill="#8fa0a8" /></g>)}
      <path d="M137 92H170V132Q153 137 137 132Z" fill="#5e3aa6" /><path d="M136 90H171V103L153 109L136 103Z" fill="#f08a3c" /><circle cx="153" cy="102" r="3" fill="#e9eef0" />
      <Folds />
    </>
  );
}

function Jacket() {
  return (
    <>
      <path d={BODY} fill="#b3752f" /><Shade />
      <path d="M97 47Q120 62 143 47L136 44Q120 52 104 44Z" fill="#6b4317" />
      <path d="M120 60V263" stroke="#7a4d1c" strokeWidth="2.5" />
      <path d="M97 46C88 50 80 55 76 60L98 86L120 62Q106 57 97 46ZM143 46C152 50 160 55 164 60L142 86L120 62Q134 57 143 46Z" fill="#5a3a1c" />
      <g stroke="#000" strokeOpacity=".22" strokeWidth="1.3">{[0, 6, 12, 18].map((d) => <path key={d} d={`M${82 + d} ${57 - d / 4}L${100 + d * 0.8} ${82 - d}M${158 - d} ${57 - d / 4}L${140 - d * 0.8} ${82 - d}`} />)}</g>
      <g fill="#a66a29" stroke="#f0c98d" strokeWidth="1.3" strokeDasharray="4 2.5">
        <path d="M71 184H108V232Q89 236 71 232Z" /><path d="M132 184H169V232Q151 236 132 232Z" /><path d="M136 104H165V138Q150 142 136 138Z" />
        <path d="M18 184L47 192M222 184L193 192M61 250Q120 261 179 250" fill="none" />
      </g>
      {[98, 128, 158, 188, 218].map((y) => <circle key={y} cx="126" cy={y} r="3.4" fill="#3d2610" />)}
      <Folds />
    </>
  );
}

function Jumper() {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <defs>
        <pattern id={id} width="26" height="24" patternUnits="userSpaceOnUse" patternTransform="translate(120 0)">
          <path d="M5 0C5 8 17 6 17 14S5 20 5 24M17 0C17 8 5 6 5 14S17 20 17 24" stroke="#8d1f33" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <path d="M23.5 0V24" stroke="#8d1f33" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="3 3" />
        </pattern>
        <pattern id={`${id}r`} width="6" height="6" patternUnits="userSpaceOnUse"><path d="M3 0V6" stroke="#7a1a2c" strokeWidth="2" /></pattern>
      </defs>
      <path d={BODY} fill="#c5344e" /><path d={BODY} fill={`url(#${id})`} /><Shade />
      {["M14 194L45 203L49 184L18 176Z", "M226 194L195 203L191 184L222 176Z", "M60 240Q120 251 180 240L180 259Q120 270 60 259Z"].map((d) => <g key={d}><path d={d} fill="#b52c45" /><path d={d} fill={`url(#${id}r)`} /></g>)}
      <path d="M94 48Q120 72 146 48L139 43Q120 58 101 43Z" fill="#a4263d" /><path d="M101 43Q120 58 139 43Q120 48 101 43Z" fill="#701527" />
      <Folds />
    </>
  );
}

function Rugby() {
  const id = useId().replace(/:/g, "");
  return (
    <>
      <defs><clipPath id={id}><path d={BODY} /></clipPath></defs>
      <g clipPath={`url(#${id})`}><path d="M0 0H240V300H0Z" fill="#f2c230" />{[92, 156, 220].map((y) => <path key={y} d={`M0 ${y}Q120 ${y + 9} 240 ${y}V${y + 32}Q120 ${y + 41} 0 ${y + 32}Z`} fill="#22386b" />)}</g>
      <Shade />
      <path d="M113 56H127V108H113Z" fill="#f6f7f5" /><path d="M113 56H127V108H113Z" fill="none" stroke="#000" strokeOpacity=".15" />
      {[72, 88, 101].map((y) => <circle key={y} cx="120" cy={y} r="2.4" fill="#b9c2c4" />)}
      <path d="M96 46Q90 52 86 60L106 78L120 58Q105 54 96 46ZM144 46Q150 52 154 60L134 78L120 58Q135 54 144 46Z" fill="#f6f7f5" stroke="#000" strokeOpacity=".12" />
      <path d="M96 46Q120 60 144 46Q120 50 96 46Z" fill="#c9cfcd" />
      <Folds />
    </>
  );
}

function Jeans() {
  return (
    <>
      <path d="M74 62H166L175 128L180 288Q156 294 131 289L121 152L109 289Q84 294 60 288L65 128Z" fill="#3f66a0" />
      <path d="M136 80C152 140 156 220 150 292Q166 292 180 288L175 128L166 62H140Z" fill="#000" fillOpacity=".1" />
      <path d="M78 130Q88 190 82 270L98 272Q104 190 98 130Z" fill="#fff" fillOpacity=".12" />
      <path d="M145 130Q152 190 146 270L160 272Q166 190 160 130Z" fill="#fff" fillOpacity=".1" />
      <path d="M74 62H166L168 78H72Z" fill="#355a90" />
      <g fill="none" stroke="#e6a94e" strokeWidth="1.5" strokeDasharray="4 2.2"><path d="M74 76H166M75 104Q92 104 97 79M165 104Q148 104 143 79M126 79V116Q126 128 119 132M61 280Q85 286 109 281M131 281Q156 286 180 280" /></g>
      <path d="M120 78V150" stroke="#27456f" strokeWidth="2" /><circle cx="120" cy="70" r="4" fill="#d99b45" />
      {[84, 104, 136, 154].map((x) => <path key={x} d={`M${x} 59h5v21h-5z`} fill="#2f5183" />)}
      <g fill="none" stroke="#000" strokeOpacity=".2" strokeWidth="2" strokeLinecap="round"><path d="M119 134Q104 142 92 140" /><path d="M122 134Q138 144 150 141" /><path d="M72 196Q84 202 92 198" /><path d="M150 202Q160 206 170 201" /></g>
    </>
  );
}

const DRAW = { fleece: Fleece, jacket: Jacket, jumper: Jumper, rugby: Rugby, jeans: Jeans };

/** `label` names it for screen readers; leave it out when nearby text already does. */
export function Garment({ kind, label, hanger = true, className = "" }: { kind: GarmentKind; label?: string; hanger?: boolean; className?: string }) {
  const Draw = DRAW[kind];
  return (
    <svg viewBox={hanger ? "0 0 240 300" : "0 22 240 278"} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {hanger && <Hanger />}
      <Draw />
    </svg>
  );
}
