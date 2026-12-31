// Coordinates refer to the upright source, before any viewport cropping.
// Focus x/y, portrait photo height in screens, desired focus height for each layout.
// The 9178 sequence follows the light into the portal, then the burner in ending B.
const portalFocus = [.50,.278,.75,.21,.292]
const altarFocus = [.50,.49,.75,.37,.32]
// The snow-covered roof and star share the same ring centre.
const riftFocus = [.50,.36,.85,.25,.34]
const framing = {
  rift:riftFocus, rift_stars:riftFocus,
  light:portalFocus, portal:portalFocus, altar:altarFocus, night:altarFocus,
  gate:[.50,.30,.80,.24,.30], street:[.556,.34,.84,.278,.30],
  9489:[.45,.39,1.03,.34,.32], 9432:[.48,.37,.89,.23,.30],
  9477:[.495,.54,.82,.22,.30], 9444:[.50,.42,.73,.21,.29],
  9478:[.495,.53,1.04,.23,.30], 9411:[.49,.45,1.08,.26,.29],
  9399:[.555,.29,.71,.20,.28], 9402:[.49,.29,.70,.20,.28],
  9101:[.50,.42,.94,.31,.31],
  9223:[.495,.395,.75,.20,.27], 9342:[.495,.32,.70,.19,.26],
  9241:[.49,.547,1.11,.225,.285], 9243:[.50,.556,.77,.235,.295],
  9273:[.39,.54,.91,.216,.265],
  9048:[.508,.525,.84,.245,.29], 9025:[.50,.58,.96,.24,.30],
  9023:[.49,.54,1.09,.24,.30],
  9386:[.444,.54,1.01,.25,.29], 9389:[.425,.48,1.06,.25,.255],
  9385:[.50,.55,1.13,.27,.30],
  9369:[.505,.39,.72,.20,.285], 9175:[.503,.568,.86,.222,.27],
  9178:[.50,.54,1.02,.225,.27]
}
const vertical = [9478,9411,9241,9023,9389,9385]
// For wide screens, preserve the skyline or roof finial when recentering
// the courtyard or doorway would otherwise crop it out.
const skyline = {
  light:.09,portal:.09,altar:.405,night:.405,
  gate:.052,street:.107,
  9023:.43,9025:.45,9048:.36,9175:.40,9178:.406,
  9223:.286,9241:.44,9243:.33,9273:.395,9342:.18,9369:.215,
  9399:.02,9402:.11,9411:.34,9432:.18,9444:.22,9477:.35,9478:.36
}
const clamp = (v,min,max) => Math.min(Math.max(min,v),max)

// The 2160 × 2100 render places the cargo door at 33.7% of the frame height.
// Lift the ramp above the actors and dialogue, then recenter in clean mode.
function steelCrop(screen, clean) {
  const portrait = screen <= 1
  const aspect = 2160/2100
  const h = Math.max(screen/aspect, portrait ? (clean ? 1.06 : 1.04) : 2.07)
  const w = h*aspect/screen
  const left = clamp(.5-w*(portrait ? .492 : .53),1-w,0)
  const y = clean ? .405 : portrait ? .222 : Math.min(.355,.19*h-.05)
  const top = Math.min(0,y-h*.337)
  const pct = v => (100*v).toFixed(4)+'%'
  return {
    image:'left:'+pct(left)+';top:'+pct(top)+';width:'+pct(w)+';height:'+pct(h)+';',
    shade:top+h>=1 ? 'display:none;' : 'height:'+pct(top+h)+';background:linear-gradient(transparent 72%,#091c2d 100%);'
  }
}

function compose(id, width, height, font, inset, clean=false) {
  if (id==='steel') return steelCrop(width/height,clean)
  if (!framing[id] || (clean && /^\d+$/.test(id))) return null
  const [x,y,zoom,py,ly] = framing[id]
  const aspect = vertical.includes(+id) ? 2/3 : 3/2
  const portrait = width <= height
  const screen = width / height
  const dock = portrait ? (width >= 600 ? clamp(.31*height,210,330) :
    Math.max(.28*height,font*8.22+inset+71)) :
    (height <= 600 ? Math.max(.40*height,128) : clamp(.31*height,210,330))
  const free = 1-dock/height
  const aim = portrait ? py*clamp(free/.69,.72,1.03) : ly*clamp(free/.60,.82,1.05)
  // Let the photo finish underneath the actors if filling the whole height
  // would push the landmark entirely behind them. Never stretch either axis.
  const minEnd = portrait ? Math.min(.60,free*.89) : .74
  const h = Math.max(screen/aspect*(!portrait && +id===9273 ? 1.18 : 1),portrait && !clean ? zoom : 1, (minEnd-aim)/(1-y))
  const w = h*aspect/screen
  const focusX = +id===9432 ? (portrait ? .36 : .39) : .50
  const left = clamp(focusX-w*x,1-w,0)
  // On compact landscape phones the controls extend over the right roof corner.
  const roofMargin = portrait ? .045 : (+id===9273 && width<760 ? 48/height : .054)
  // Without dialogue, keep the crescent in the same sky as the preceding shot.
  const horizon = clean && (id==='altar' || id==='night') ? .09 : skyline[id]
  const limit = horizon === undefined ? -h : roofMargin-h*horizon
  const top = clamp(Math.max(clean ? (1-h)/2 : aim-h*y,limit),minEnd-h,0)
  const end = Math.min(1,top+h)
  const pct = n => (100*n).toFixed(4)+'%'
  return {
    image:'left:'+pct(left)+';top:'+pct(top)+';width:'+pct(w)+';height:'+pct(h)+';',
    shade:end < .99999 ? 'height:'+pct(end)+';background:linear-gradient(transparent 64%,rgba(9,28,45,.22) 77%,#091c2d 99%);' : 'display:none;'
  }
}
module.exports = { compose, framing }
