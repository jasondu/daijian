export const model = 'nano-banana-3-layer-decomposition'
const cut = description => description + ' Keep visible metal, stones, reflections and only its subtle translucent contact shadow at the exact source coordinates. Leave chain holes and all occluded parts clear. No skin, table, other jewelry or background pixels. Full size transparent canvas, no resizing or centering.'
export const plan = {
  base: {
    source:'hand', keys:['background','shadow','hand'],
    prompts:[
      'The empty original beige studio wall and cream stone tabletop. Remove the entire arm, hand and its cast shadow. Preserve the exact horizon, texture and warm light.',
      'Only the soft cast shadow of the entire hand and forearm on the tabletop, including contact shadows near the fingertips. Translucent shadow on a transparent canvas. No skin, table texture, or background.',
      'The complete bare forearm entering from the left, wrist, hand and all fingers with original manicure, on a transparent canvas. Retain the exact silhouette, scale, position, lighting gradients, fine pores and continuous natural skin texture across the wrist. No jewelry, smoothing, table, cast shadow or background.'
    ]
  },
  wrist:{
    source:'stack', keys:[null,'piece0','piece1','piece2','piece3','piece4'],
    prompts:[
      'Original scene without the four wrist ornaments and the lowest pinky ring. Keep the other rings on the hand in this background. Do not move the hand or change the framing.',
      cut('First bracelet from left only, near x=22%: large rounded rectangular gold links set with tiny white diamonds.'),
      cut('Second bracelet from left only, x=25%: smaller linked gold chain with two round diamond stations.'),
      cut('Third bracelet from left only, x=28%: slender rigid polished yellow gold bangle with small diamond collar.'),
      cut('Fourth and rightmost bracelet alone, x=32%: white metal pavé hinged bangle, including its visible underside below the wrist.'),
      cut('Only the lowest ring, on the pinky, x=66%, y=70%: small round diamond on a fine yellow gold pavé band.')
    ]
  },
  rings:{
    source:'stack', keys:[null,'piece5','piece6','piece7','piece8','piece9'],
    prompts:[
      'Original scene without the five ring designs listed below. Keep all four wrist ornaments and the lowest pinky ring on the hand in this background. Do not move the hand or change framing.',
      cut('Only the matched pair of narrow pavé rings at the base of the ring finger (x=70%, y=59%). BOTH adjacent parallel bands, gold and silver, together as a single layer.'),
      cut('Only the slim gold midi ring with a tiny solitaire, x=80%, y=70%, on the ring finger near the fingertip. Exclude the touching white diamond ring above.'),
      cut('Only the square cushion-cut diamond solitaire on a white metal band, x=73%, y=47%, at the base of the middle finger.'),
      cut('Only the white diamond curved midi band on the middle finger, x=83%, y=60%, with a round stone. Exclude the gold ring below.'),
      cut('Only the topmost ring near x=73%, y=35% on the index finger: a round clear solitaire in yellow gold with a slender polished band.')
    ]
  }
}
