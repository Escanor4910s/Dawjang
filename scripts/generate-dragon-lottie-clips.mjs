// scripts/generate-dragon-lottie-clips.mjs
// Génère les 8 clips vectoriels Lottie propres (512×512, 30 FPS, proportions chibi/Duolingo,
// aplats contrastés sans contour noir grossier, squash & stretch) dans assets/lottie-src/.
// Remplaçables à tout moment par des exports Figma / Lottie Creator / Glaxnimate portant les mêmes noms.

import fs from "node:fs";
import path from "node:path";

const OUT_DIR = path.resolve("assets/lottie-src");

/** Convertit un hex #RRGGBB en tableau RGBA Lottie [0..1, 0..1, 0..1, 1] */
function hex(h) {
  const clean = h.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [Number(r.toFixed(4)), Number(g.toFixed(4)), Number(b.toFixed(4)), 1];
}

// Palette DawJang Dragon (émeraude studio, menthe lumineuse, crème douce, or impérial)
const C = {
  emerald: hex("#26B97A"),
  emeraldDeep: hex("#17895A"),
  emeraldWing: hex("#1E9E68"),
  emeraldLight: hex("#52DA9F"),
  bellyCream: hex("#FAF1D6"),
  bellyShade: hex("#EFE0B6"),
  gold: hex("#F5BD41"),
  goldLight: hex("#FFE694"),
  amberFlame: hex("#F2783B"),
  coralBlush: hex("#F5958A"),
  eyeInk: hex("#102A20"),
  white: hex("#FFFFFF"),
  dropBlue: hex("#60A5FA"),
  zzzTint: hex("#94A3B8"),
  shadow: hex("#0A2218"),
};

function staticProp(val) {
  return { a: 0, k: val };
}

function kf1D(frames) {
  return {
    a: 1,
    k: frames.map((item, idx) => {
      const [t, val] = item;
      if (idx === frames.length - 1) return { t, s: [val] };
      return {
        t,
        s: [val],
        i: { x: [0.36], y: [1] },
        o: { x: [0.22], y: [0] },
      };
    }),
  };
}

function kf2D(frames) {
  return {
    a: 1,
    k: frames.map((item, idx) => {
      const [t, x, y] = item;
      if (idx === frames.length - 1) return { t, s: [x, y, 0] };
      return {
        t,
        s: [x, y, 0],
        i: { x: [0.36], y: [1] },
        o: { x: [0.22], y: [0] },
      };
    }),
  };
}

function groupTransform(opts = {}) {
  return {
    ty: "tr",
    p: staticProp(opts.p ?? [0, 0]),
    a: staticProp(opts.a ?? [0, 0]),
    s: staticProp(opts.s ?? [100, 100]),
    r: staticProp(opts.r ?? 0),
    o: staticProp(opts.o ?? 100),
    sk: staticProp(0),
    sa: staticProp(0),
  };
}

function fill(color, opacity = 100) {
  return { ty: "fl", c: staticProp(color), o: staticProp(opacity), r: 1, nm: "fill" };
}

function stroke(color, width = 8, opacity = 100) {
  return {
    ty: "st",
    c: staticProp(color),
    o: staticProp(opacity),
    w: staticProp(width),
    lc: 2,
    lj: 2,
    nm: "stroke",
  };
}

function ellipseShape(w, h, cx = 0, cy = 0) {
  return { ty: "el", d: 1, s: staticProp([w, h]), p: staticProp([cx, cy]), nm: "el" };
}

function rectShape(w, h, r = 12, cx = 0, cy = 0) {
  return {
    ty: "rc",
    d: 1,
    s: staticProp([w, h]),
    p: staticProp([cx, cy]),
    r: staticProp(r),
    nm: "rc",
  };
}

function pathShape(v, i, o, closed = true) {
  return {
    ty: "sh",
    d: 1,
    ks: staticProp({ c: closed, v, i, o }),
    nm: "sh",
  };
}

function starShape(points, innerR, outerR, cx = 0, cy = 0) {
  return {
    ty: "sr",
    sy: 1,
    d: 1,
    pt: staticProp(points),
    p: staticProp([cx, cy]),
    r: staticProp(0),
    ir: staticProp(innerR),
    is: staticProp(0),
    or: staticProp(outerR),
    os: staticProp(0),
    nm: "star",
  };
}

function group(nm, items, tr = {}) {
  return { ty: "gr", nm, it: [...items, groupTransform(tr)] };
}

function shapeLayer({ ind, nm, parent, op, ks = {}, shapes }) {
  const layer = {
    ddd: 0,
    ind,
    ty: 4,
    nm,
    sr: 1,
    ks: {
      o: ks.o ?? staticProp(100),
      r: ks.r ?? staticProp(0),
      p: ks.p ?? staticProp([0, 0, 0]),
      a: ks.a ?? staticProp([0, 0, 0]),
      s: ks.s ?? staticProp([100, 100, 100]),
    },
    ao: 0,
    shapes,
    ip: 0,
    op,
    st: 0,
    bm: 0,
  };
  if (parent !== undefined) layer.parent = parent;
  return layer;
}

/**
 * Construit un clip Lottie 512×512 à 30 FPS sur un squelette unifié (proportions Duolingo/Chibi) :
 * - Tête généreuse (~52 % hauteur), corps compact (~36 %), pattes douces (~12 %)
 * - Aplats géométriques épurés, zéro trait noir interne disgracieux
 * - Parenting natif : body -> head -> eyes/mouth/crown ; body -> wings/tail
 */
function buildDragonClip({
  name,
  op,
  bodyP,
  bodyS,
  bodyR,
  headR,
  headP,
  leftWingR,
  rightWingR,
  tailR,
  shadowS,
  shadowO,
  eyeMode = "open", // "open" | "happy" | "closed" | "focused" | "empathetic"
  blinkFrames = null,
  mouthMode = "smile", // "smile" | "joy" | "focus" | "wince" | "sleep"
  showCrown = false,
  fx = "none", // "none" | "sparks" | "droplet" | "flames" | "zzz" | "levelup"
}) {
  const layers = [];

  // 1. FX (frontmost)
  if (fx === "sparks" || fx === "levelup") {
    const burstO =
      fx === "levelup"
        ? kf1D([
            [0, 0],
            [16, 0],
            [24, 100],
            [56, 100],
            [op, 0],
          ])
        : kf1D([
            [0, 0],
            [8, 100],
            [Math.round(op * 0.65), 100],
            [op, 0],
          ]);
    const burstS =
      fx === "levelup"
        ? kf2D([
            [0, 50, 50],
            [18, 60, 60],
            [36, 118, 118],
            [op, 95, 95],
          ])
        : kf2D([
            [0, 60, 60],
            [14, 112, 112],
            [op, 85, 85],
          ]);

    layers.push(
      shapeLayer({
        ind: 1,
        nm: "fx_sparks",
        op,
        ks: { p: staticProp([256, 220, 0]), o: burstO, s: burstS },
        shapes: [
          group("star_tl", [starShape(4, 6, 18, -140, -100), fill(C.gold)]),
          group("star_tr", [starShape(4, 5, 15, 145, -88), fill(C.goldLight)]),
          group("star_top", [starShape(4, 4, 12, 8, -155), fill(C.emeraldLight)]),
          group("dot_l", [ellipseShape(12, 12, -162, -16), fill(C.goldLight)]),
          group("dot_r", [ellipseShape(10, 10, 160, 12), fill(C.gold)]),
        ],
      })
    );
  }

  if (fx === "droplet") {
    layers.push(
      shapeLayer({
        ind: 1,
        nm: "fx_droplet",
        op,
        ks: {
          p: kf2D([
            [0, 344, 142],
            [14, 346, 156],
            [34, 348, 178],
            [op, 348, 186],
          ]),
          o: kf1D([
            [0, 0],
            [8, 95],
            [32, 85],
            [op, 0],
          ]),
        },
        shapes: [
          group("drop", [
            pathShape(
              [
                [0, -16],
                [11, 5],
                [0, 16],
                [-11, 5],
              ],
              [
                [0, 0],
                [0, -8],
                [7, 0],
                [0, 8],
              ],
              [
                [0, 0],
                [0, 8],
                [-7, 0],
                [0, -8],
              ],
              true
            ),
            fill(C.dropBlue),
          ]),
          group("drop_hi", [ellipseShape(4, 7, -3, 3), fill(C.white, 70)]),
        ],
      })
    );
  }

  if (fx === "flames") {
    layers.push(
      shapeLayer({
        ind: 1,
        nm: "fx_flames",
        op,
        ks: {
          p: kf2D([
            [0, 256, 232],
            [15, 256, 222],
            [30, 256, 234],
            [45, 256, 220],
            [op, 256, 232],
          ]),
          s: kf2D([
            [0, 96, 96],
            [15, 106, 108],
            [30, 98, 96],
            [45, 108, 106],
            [op, 96, 96],
          ]),
        },
        shapes: [
          group("flame_l", [
            ellipseShape(18, 28, -138, -68),
            fill(C.amberFlame, 90),
          ]),
          group("flame_l_core", [
            ellipseShape(10, 16, -138, -64),
            fill(C.goldLight),
          ]),
          group("flame_r", [
            ellipseShape(18, 28, 138, -62),
            fill(C.amberFlame, 90),
          ]),
          group("flame_r_core", [
            ellipseShape(10, 16, 138, -58),
            fill(C.goldLight),
          ]),
          group("flame_top", [
            starShape(4, 5, 14, 0, -148),
            fill(C.gold),
          ]),
        ],
      })
    );
  }

  if (fx === "zzz") {
    layers.push(
      shapeLayer({
        ind: 1,
        nm: "fx_zzz",
        op,
        ks: {
          p: kf2D([
            [0, 348, 152],
            [54, 366, 118],
            [op, 382, 86],
          ]),
          o: kf1D([
            [0, 0],
            [20, 90],
            [82, 80],
            [op, 0],
          ]),
        },
        shapes: [
          group("z_big", [
            pathShape(
              [
                [-14, -14],
                [14, -14],
                [-14, 14],
                [14, 14],
              ],
              [
                [0, 0],
                [0, 0],
                [0, 0],
                [0, 0],
              ],
              [
                [0, 0],
                [0, 0],
                [0, 0],
                [0, 0],
              ],
              false
            ),
            stroke(C.zzzTint, 6),
          ]),
          group(
            "z_small",
            [
              pathShape(
                [
                  [-9, -9],
                  [9, -9],
                  [-9, 9],
                  [9, 9],
                ],
                [
                  [0, 0],
                  [0, 0],
                  [0, 0],
                  [0, 0],
                ],
                [
                  [0, 0],
                  [0, 0],
                  [0, 0],
                  [0, 0],
                ],
                false
              ),
              stroke(C.zzzTint, 4.5, 75),
            ],
            { p: [-24, 28] }
          ),
        ],
      })
    );
  }

  // 2. Crown prop (optional on levelUp)
  if (showCrown) {
    layers.push(
      shapeLayer({
        ind: 2,
        nm: "prop_crown",
        parent: 5,
        op,
        ks: {
          p: staticProp([0, -108, 0]),
          s: kf2D([
            [0, 0, 0],
            [20, 0, 0],
            [34, 118, 118],
            [46, 100, 100],
            [op, 100, 100],
          ]),
        },
        shapes: [
          group("crown_body", [
            pathShape(
              [
                [-34, 16],
                [-40, -16],
                [-16, -2],
                [0, -24],
                [16, -2],
                [40, -16],
                [34, 16],
              ],
              Array(7).fill([0, 0]),
              Array(7).fill([0, 0]),
              true
            ),
            fill(C.gold),
          ]),
          group("crown_gem", [ellipseShape(10, 10, 0, 2), fill(C.emerald)]),
        ],
      })
    );
  }

  // 3. Eyes + brows + mouth (parent = 5 head)
  const eyeScale =
    blinkFrames && eyeMode === "open"
      ? kf2D([
          [0, 100, 100],
          [blinkFrames[0], 100, 100],
          [blinkFrames[1], 106, 12],
          [blinkFrames[2], 100, 100],
          [op, 100, 100],
        ])
      : staticProp([100, 100, 100]);

  const eyeShapes = [];
  if (eyeMode === "happy") {
    eyeShapes.push(
      group("happy_l", [
        pathShape(
          [
            [-58, 0],
            [-36, -16],
            [-14, 0],
          ],
          [
            [0, 0],
            [-10, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [10, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 9),
      ]),
      group("happy_r", [
        pathShape(
          [
            [14, 0],
            [36, -16],
            [58, 0],
          ],
          [
            [0, 0],
            [-10, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [10, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 9),
      ])
    );
  } else if (eyeMode === "closed") {
    eyeShapes.push(
      group("sleep_l", [
        pathShape(
          [
            [-58, -4],
            [-36, 8],
            [-14, -4],
          ],
          [
            [0, 0],
            [-10, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [10, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 8),
      ]),
      group("sleep_r", [
        pathShape(
          [
            [14, -4],
            [36, 8],
            [58, -4],
          ],
          [
            [0, 0],
            [-10, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [10, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 8),
      ])
    );
  } else {
    // Expressive large Duolingo-style glossy eyes
    eyeShapes.push(
      group("sclera_l", [ellipseShape(48, 52, -38, -4), fill(C.white)]),
      group("sclera_r", [ellipseShape(48, 52, 38, -4), fill(C.white)]),
      group("pupil_l", [ellipseShape(30, 34, -35, -3), fill(C.eyeInk)]),
      group("pupil_r", [ellipseShape(30, 34, 35, -3), fill(C.eyeInk)]),
      group("catch_l", [ellipseShape(11, 11, -43, -12), fill(C.white)]),
      group("catch_r", [ellipseShape(11, 11, 27, -12), fill(C.white)]),
      group("catch_l2", [ellipseShape(5, 5, -28, 4), fill(C.white, 85)]),
      group("catch_r2", [ellipseShape(5, 5, 42, 4), fill(C.white, 85)])
    );
    if (eyeMode === "focused") {
      eyeShapes.push(
        group("brow_l", [
          pathShape(
            [
              [-62, -36],
              [-16, -26],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            false
          ),
          stroke(C.emeraldDeep, 8),
        ]),
        group("brow_r", [
          pathShape(
            [
              [16, -26],
              [62, -36],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            false
          ),
          stroke(C.emeraldDeep, 8),
        ])
      );
    } else if (eyeMode === "empathetic") {
      eyeShapes.push(
        group("brow_l", [
          pathShape(
            [
              [-62, -26],
              [-18, -36],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            false
          ),
          stroke(C.emeraldDeep, 7),
        ]),
        group("brow_r", [
          pathShape(
            [
              [18, -36],
              [62, -26],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            [
              [0, 0],
              [0, 0],
            ],
            false
          ),
          stroke(C.emeraldDeep, 7),
        ])
      );
    }
  }

  layers.push(
    shapeLayer({
      ind: 3,
      nm: "eyes",
      parent: 5,
      op,
      ks: { p: staticProp([0, 4, 0]), s: eyeScale },
      shapes: eyeShapes,
    })
  );

  // 4. Mouth & blush cheeks (parent = 5 head)
  const mouthShapes = [
    group("cheek_l", [ellipseShape(24, 14, -72, 22), fill(C.coralBlush, 48)]),
    group("cheek_r", [ellipseShape(24, 14, 72, 22), fill(C.coralBlush, 48)]),
    // Soft twin nostrils (no ugly snout seam!)
    group("nostril_l", [ellipseShape(6, 8, -10, 20), fill(C.emeraldDeep, 70)]),
    group("nostril_r", [ellipseShape(6, 8, 10, 20), fill(C.emeraldDeep, 70)]),
  ];

  if (mouthMode === "joy") {
    mouthShapes.push(
      group("mouth_joy", [
        pathShape(
          [
            [-26, 36],
            [0, 62],
            [26, 36],
          ],
          [
            [0, 0],
            [-18, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [18, 0],
            [0, 0],
          ],
          true
        ),
        fill(C.eyeInk),
      ]),
      group("tongue", [ellipseShape(24, 12, 0, 50), fill(C.coralBlush)])
    );
  } else if (mouthMode === "wince") {
    mouthShapes.push(
      group("mouth_wince", [
        pathShape(
          [
            [-18, 46],
            [0, 38],
            [18, 46],
          ],
          [
            [0, 0],
            [-8, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [8, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 6.5),
      ])
    );
  } else if (mouthMode === "focus") {
    mouthShapes.push(
      group("mouth_focus", [
        pathShape(
          [
            [-16, 42],
            [16, 40],
          ],
          [
            [0, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 6.5),
      ])
    );
  } else if (mouthMode === "sleep") {
    mouthShapes.push(
      group("mouth_sleep", [ellipseShape(14, 10, 0, 44), fill(C.eyeInk, 75)])
    );
  } else {
    mouthShapes.push(
      group("mouth_smile", [
        pathShape(
          [
            [-22, 38],
            [0, 50],
            [22, 38],
          ],
          [
            [0, 0],
            [-10, 0],
            [0, 0],
          ],
          [
            [0, 0],
            [10, 0],
            [0, 0],
          ],
          false
        ),
        stroke(C.eyeInk, 7),
      ])
    );
  }

  layers.push(
    shapeLayer({
      ind: 4,
      nm: "mouth",
      parent: 5,
      op,
      ks: { p: staticProp([0, 0, 0]) },
      shapes: mouthShapes,
    })
  );

  // 5. Head (parent = 6 body) — seamless chibi silhouette (zero internal seam lines!)
  layers.push(
    shapeLayer({
      ind: 5,
      nm: "head",
      parent: 6,
      op,
      ks: {
        p: headP ?? staticProp([0, -102, 0]),
        r: headR ?? staticProp(0),
      },
      shapes: [
        // Twin soft golden horns behind crest
        group("horn_l", [
          pathShape(
            [
              [-52, -74],
              [-72, -118],
              [-24, -88],
            ],
            [
              [0, 0],
              [-8, 6],
              [0, 0],
            ],
            [
              [0, 0],
              [8, -4],
              [0, 0],
            ],
            true
          ),
          fill(C.gold),
        ]),
        group("horn_r", [
          pathShape(
            [
              [52, -74],
              [72, -118],
              [24, -88],
            ],
            [
              [0, 0],
              [8, -4],
              [0, 0],
            ],
            [
              [0, 0],
              [-8, 6],
              [0, 0],
            ],
            true
          ),
          fill(C.gold),
        ]),
        // Side emerald ear-fins
        group("ear_l", [
          ellipseShape(46, 26, -100, -16),
          fill(C.emeraldDeep),
        ], { r: -22 }),
        group("ear_r", [
          ellipseShape(46, 26, 100, -16),
          fill(C.emeraldDeep),
        ], { r: 22 }),
        // Main unified chibi head volume
        group("skull", [ellipseShape(196, 174, 0, 0), fill(C.emerald)]),
        // Soft forehead highlight crescent
        group("forehead_glow", [
          ellipseShape(96, 46, 0, -56),
          fill(C.emeraldLight, 45),
        ]),
        // Small crest diamond on brow
        group("crest_gem", [
          starShape(4, 5, 11, 0, -76),
          fill(C.goldLight),
        ]),
      ],
    })
  );

  // 6. Body + inset cream belly + cute feet (root animated character rig)
  layers.push(
    shapeLayer({
      ind: 6,
      nm: "body",
      op,
      ks: {
        p: bodyP ?? staticProp([256, 306, 0]),
        s: bodyS ?? staticProp([100, 100, 100]),
        r: bodyR ?? staticProp(0),
      },
      shapes: [
        // Main compact torso
        group("torso", [ellipseShape(148, 152, 0, 12), fill(C.emerald)]),
        // Cream belly cleanly inset INSIDE the torso (zero overflow!)
        group("belly", [ellipseShape(94, 106, 0, 22), fill(C.bellyCream)]),
        // Subtle nested belly ribs strictly within belly ellipse width
        group("rib_1", [rectShape(54, 5, 3, 0, -2), fill(C.bellyShade, 85)]),
        group("rib_2", [rectShape(62, 5, 3, 0, 22), fill(C.bellyShade, 85)]),
        group("rib_3", [rectShape(50, 5, 3, 0, 46), fill(C.bellyShade, 85)]),
        // Cute rounded feet tucked at base
        group("foot_l", [ellipseShape(46, 28, -44, 82), fill(C.emeraldDeep)]),
        group("foot_r", [ellipseShape(46, 28, 44, 82), fill(C.emeraldDeep)]),
        // Cute little front paws
        group("paw_l", [ellipseShape(28, 22, -62, 16), fill(C.emeraldLight)]),
        group("paw_r", [ellipseShape(28, 22, 62, 16), fill(C.emeraldLight)]),
      ],
    })
  );

  // 7. Left wing (behind body, parent = 6)
  layers.push(
    shapeLayer({
      ind: 7,
      nm: "wing_left",
      parent: 6,
      op,
      ks: {
        p: staticProp([-64, -18, 0]),
        r: leftWingR ?? staticProp(0),
      },
      shapes: [
        group("wing_l_outer", [
          pathShape(
            [
              [0, 0],
              [-76, -54],
              [-96, 8],
              [-48, 34],
            ],
            [
              [0, 0],
              [14, -16],
              [-14, -22],
              [-16, 12],
            ],
            [
              [-28, -28],
              [-20, 18],
              [12, 18],
              [16, -6],
            ],
            true
          ),
          fill(C.emeraldWing),
        ]),
        group("wing_l_inner", [
          ellipseShape(42, 24, -46, -6),
          fill(C.gold, 78),
        ], { r: -18 }),
      ],
    })
  );

  // 8. Right wing (behind body, parent = 6)
  layers.push(
    shapeLayer({
      ind: 8,
      nm: "wing_right",
      parent: 6,
      op,
      ks: {
        p: staticProp([64, -18, 0]),
        r: rightWingR ?? staticProp(0),
      },
      shapes: [
        group("wing_r_outer", [
          pathShape(
            [
              [0, 0],
              [76, -54],
              [96, 8],
              [48, 34],
            ],
            [
              [0, 0],
              [-14, -16],
              [14, -22],
              [16, 12],
            ],
            [
              [28, -28],
              [20, 18],
              [-12, 18],
              [-16, -6],
            ],
            true
          ),
          fill(C.emeraldWing),
        ]),
        group("wing_r_inner", [
          ellipseShape(42, 24, 46, -6),
          fill(C.gold, 78),
        ], { r: 18 }),
      ],
    })
  );

  // 9. Tail (behind body, parent = 6)
  layers.push(
    shapeLayer({
      ind: 9,
      nm: "tail",
      parent: 6,
      op,
      ks: {
        p: staticProp([56, 56, 0]),
        r: tailR ?? staticProp(0),
      },
      shapes: [
        group("tail_curve", [
          pathShape(
            [
              [0, 0],
              [52, -8],
              [78, -36],
              [44, 18],
            ],
            [
              [0, 0],
              [-14, 12],
              [-10, 14],
              [16, -4],
            ],
            [
              [18, 12],
              [18, -8],
              [8, 18],
              [-18, 4],
            ],
            true
          ),
          fill(C.emeraldDeep),
        ]),
        group("tail_tip", [starShape(4, 4, 11, 76, -38), fill(C.gold)]),
      ],
    })
  );

  // 10. Soft ground shadow (bottommost)
  layers.push(
    shapeLayer({
      ind: 10,
      nm: "shadow",
      op,
      ks: {
        p: staticProp([256, 422, 0]),
        s: shadowS ?? staticProp([100, 100, 100]),
        o: shadowO ?? staticProp(20),
      },
      shapes: [group("ground_shadow", [ellipseShape(168, 28, 0, 0), fill(C.shadow)])],
    })
  );

  return {
    v: "5.7.4",
    fr: 30,
    ip: 0,
    op,
    w: 512,
    h: 512,
    nm: name,
    ddd: 0,
    assets: [],
    layers,
  };
}

const CLIP_DEFS = [
  // 1. IDLE (3.0 s / 90f, loop)
  buildDragonClip({
    name: "dragon_idle",
    op: 90,
    bodyP: kf2D([
      [0, 256, 306],
      [45, 256, 300],
      [90, 256, 306],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [45, 98, 102.5],
      [90, 100, 100],
    ]),
    headR: kf1D([
      [0, 0],
      [45, 2],
      [90, 0],
    ]),
    leftWingR: kf1D([
      [0, 0],
      [6, -2],
      [51, 8],
      [90, 0],
    ]),
    rightWingR: kf1D([
      [0, 0],
      [6, 2],
      [51, -8],
      [90, 0],
    ]),
    tailR: kf1D([
      [0, 0],
      [30, 8],
      [65, -6],
      [90, 0],
    ]),
    shadowS: kf2D([
      [0, 100, 100],
      [45, 95, 95],
      [90, 100, 100],
    ]),
    eyeMode: "open",
    blinkFrames: [58, 60, 63],
    mouthMode: "smile",
  }),

  // 2. GREETING (1.6 s / 48f, one-shot)
  buildDragonClip({
    name: "dragon_greeting",
    op: 48,
    bodyP: kf2D([
      [0, 256, 306],
      [6, 256, 316],
      [18, 256, 270],
      [32, 256, 310],
      [48, 256, 306],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [6, 108, 92],
      [18, 93, 109],
      [32, 105, 96],
      [48, 100, 100],
    ]),
    headR: kf1D([
      [0, 0],
      [16, -7],
      [30, 6],
      [48, 0],
    ]),
    leftWingR: kf1D([
      [0, 0],
      [12, 28],
      [22, -10],
      [32, 22],
      [48, 0],
    ]),
    rightWingR: kf1D([
      [0, 0],
      [12, -26],
      [26, 8],
      [48, 0],
    ]),
    tailR: kf1D([
      [0, 0],
      [14, 18],
      [28, -12],
      [48, 0],
    ]),
    shadowS: kf2D([
      [0, 100, 100],
      [18, 76, 76],
      [32, 104, 104],
      [48, 100, 100],
    ]),
    eyeMode: "happy",
    mouthMode: "joy",
    fx: "sparks",
  }),

  // 3. FOCUS (2.4 s / 72f, loop)
  buildDragonClip({
    name: "dragon_focus",
    op: 72,
    bodyP: kf2D([
      [0, 256, 308],
      [36, 256, 304],
      [72, 256, 308],
    ]),
    bodyR: kf1D([
      [0, 3],
      [36, 4.5],
      [72, 3],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [36, 99, 101.5],
      [72, 100, 100],
    ]),
    headR: kf1D([
      [0, 2],
      [36, 3.5],
      [72, 2],
    ]),
    leftWingR: kf1D([
      [0, -6],
      [36, -2],
      [72, -6],
    ]),
    rightWingR: kf1D([
      [0, 6],
      [36, 2],
      [72, 6],
    ]),
    tailR: kf1D([
      [0, -4],
      [36, 4],
      [72, -4],
    ]),
    eyeMode: "focused",
    blinkFrames: [46, 48, 51],
    mouthMode: "focus",
  }),

  // 4. CELEBRATE (1.8 s / 54f, one-shot)
  buildDragonClip({
    name: "dragon_celebrate",
    op: 54,
    bodyP: kf2D([
      [0, 256, 306],
      [7, 256, 320],
      [22, 256, 254],
      [38, 256, 312],
      [54, 256, 306],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [7, 110, 90],
      [22, 92, 110],
      [38, 106, 95],
      [54, 100, 100],
    ]),
    leftWingR: kf1D([
      [0, 0],
      [18, 34],
      [30, -14],
      [42, 18],
      [54, 0],
    ]),
    rightWingR: kf1D([
      [0, 0],
      [18, -34],
      [30, 14],
      [42, -18],
      [54, 0],
    ]),
    tailR: kf1D([
      [0, 0],
      [14, 22],
      [28, -18],
      [42, 14],
      [54, 0],
    ]),
    shadowS: kf2D([
      [0, 100, 100],
      [22, 68, 68],
      [38, 105, 105],
      [54, 100, 100],
    ]),
    eyeMode: "happy",
    mouthMode: "joy",
    fx: "sparks",
  }),

  // 5. WRONG (1.5 s / 45f, one-shot — empathique, jamais punitif)
  buildDragonClip({
    name: "dragon_wrong",
    op: 45,
    bodyP: kf2D([
      [0, 256, 306],
      [12, 252, 314],
      [28, 256, 310],
      [45, 256, 306],
    ]),
    bodyR: kf1D([
      [0, 0],
      [12, -4.5],
      [28, 2],
      [45, 0],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [12, 104, 96],
      [45, 100, 100],
    ]),
    headR: kf1D([
      [0, 0],
      [14, -6],
      [28, 4],
      [45, 0],
    ]),
    leftWingR: kf1D([
      [0, 0],
      [14, -14],
      [45, 0],
    ]),
    rightWingR: kf1D([
      [0, 0],
      [14, 14],
      [45, 0],
    ]),
    eyeMode: "empathetic",
    mouthMode: "wince",
    fx: "droplet",
  }),

  // 6. STREAK (2.0 s / 60f, loop)
  buildDragonClip({
    name: "dragon_streak",
    op: 60,
    bodyP: kf2D([
      [0, 256, 294],
      [15, 256, 282],
      [30, 256, 296],
      [45, 256, 282],
      [60, 256, 294],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [15, 96, 105],
      [30, 103, 98],
      [45, 96, 105],
      [60, 100, 100],
    ]),
    leftWingR: kf1D([
      [0, 8],
      [15, 30],
      [30, -6],
      [45, 30],
      [60, 8],
    ]),
    rightWingR: kf1D([
      [0, -8],
      [15, -30],
      [30, 6],
      [45, -30],
      [60, -8],
    ]),
    tailR: kf1D([
      [0, 0],
      [15, 16],
      [30, -14],
      [45, 16],
      [60, 0],
    ]),
    shadowS: kf2D([
      [0, 86, 86],
      [15, 76, 76],
      [30, 88, 88],
      [45, 76, 76],
      [60, 86, 86],
    ]),
    eyeMode: "open",
    mouthMode: "joy",
    fx: "flames",
  }),

  // 7. RESTING (3.6 s / 108f, loop — mode silence Examen Blanc)
  buildDragonClip({
    name: "dragon_resting",
    op: 108,
    bodyP: kf2D([
      [0, 256, 314],
      [54, 256, 309],
      [108, 256, 314],
    ]),
    bodyS: kf2D([
      [0, 102, 98],
      [54, 98, 103],
      [108, 102, 98],
    ]),
    headR: kf1D([
      [0, -5],
      [54, -2],
      [108, -5],
    ]),
    leftWingR: kf1D([
      [0, -14],
      [54, -9],
      [108, -14],
    ]),
    rightWingR: kf1D([
      [0, 14],
      [54, 9],
      [108, 14],
    ]),
    eyeMode: "closed",
    mouthMode: "sleep",
    fx: "zzz",
  }),

  // 8. LEVELUP (2.4 s / 72f, one-shot — charge + lévitation + couronne dorée)
  buildDragonClip({
    name: "dragon_levelup",
    op: 72,
    bodyP: kf2D([
      [0, 256, 306],
      [16, 256, 326],
      [32, 256, 238],
      [48, 256, 248],
      [60, 256, 312],
      [72, 256, 306],
    ]),
    bodyS: kf2D([
      [0, 100, 100],
      [16, 112, 88],
      [32, 94, 110],
      [48, 104, 104],
      [60, 106, 95],
      [72, 100, 100],
    ]),
    leftWingR: kf1D([
      [0, 0],
      [16, -16],
      [30, 38],
      [44, -8],
      [56, 26],
      [72, 0],
    ]),
    rightWingR: kf1D([
      [0, 0],
      [16, 16],
      [30, -38],
      [44, 8],
      [56, -26],
      [72, 0],
    ]),
    tailR: kf1D([
      [0, 0],
      [24, 24],
      [46, -20],
      [72, 0],
    ]),
    shadowS: kf2D([
      [0, 100, 100],
      [16, 110, 110],
      [32, 62, 62],
      [48, 68, 68],
      [72, 100, 100],
    ]),
    eyeMode: "happy",
    mouthMode: "joy",
    showCrown: true,
    fx: "levelup",
  }),
];

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const clip of CLIP_DEFS) {
  const target = path.join(OUT_DIR, `${clip.nm}.json`);
  fs.writeFileSync(target, JSON.stringify(clip));
  console.log(`✔ ${target} (${clip.op} frames)`);
}
