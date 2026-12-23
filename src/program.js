/* ---------- program: German Volume Training, six 15-day blocks ----------
   Upper days follow the book's tables. Leg day (Day 2) is custom. */
const BLOCKS = [
  {b:1, phase:"I", kind:"Volume", dose:"5 × 8–10", plate:"green", pct:0.60, brief:"The on-ramp. Five sets per lift, not ten, to build the work capacity that ten sets need. Pick loads you could lift about 20 times and keep them for all five sets."},
  {b:2, phase:"I", kind:"Strength", dose:"5 × 6–8", plate:"green", pct:0.70, brief:"Fewer reps, heavier loads, a little more rest. This is what makes the weights feel lighter when the reps go back up."},
  {b:3, phase:"II", kind:"Volume", dose:"10 × 10", plate:"yellow", pct:0.60, brief:"The real thing: 100 reps of one press and one pull, same weight throughout. The first sets should feel too easy. Only the last three should be hard."},
  {b:4, phase:"II", kind:"Strength", dose:"10 × 6", plate:"yellow", pct:0.70, brief:"Ten sets again, but six reps and heavier loads."},
  {b:5, phase:"III", kind:"Volume", dose:"10 × 10", plate:"red", pct:0.60, brief:"Hardest block. The ten sets are no longer paired: finish all of lift A, then all of lift B, with only 60 s between sets."},
  {b:6, phase:"III", kind:"Strength", dose:"10 × 6", plate:"red", pct:0.70, brief:"Last block: ten straight sets of six with 90 s rest. After this, leave GVT for a different style of training."}
];
const DAYS = ["A","L","T"];
const DAY = {
  A:{title:"Arms & chest", tab:"Arms", gap:1, focus:"Close-grip pressing and curls. This is the book's arm day, and it is also where your chest work comes from."},
  L:{title:"Whole leg day", tab:"Legs", gap:2, focus:"Not from the book: squat, hinge, single-leg, leg curl, inner or outer hip and calves, with new exercises every block."},
  T:{title:"Torso", tab:"Torso", gap:2, focus:"Overhead pressing paired with chin-up and row patterns."}
};
/* Percent of 1-rep max by max reps, from the book's Table 1; 21+ extended by hand */
const PCT = [0,1,.943,.906,.881,.856,.831,.807,.786,.765,.744,.723,.703,.688,.675,.662,.65,.638,.627,.616,.606,.597,.588,.58];

/* ref: [source exercise id, factor] used only to estimate a first load. up: the rep starts with the lift. ph: per hand. */
const E = {
  /* chest & triceps */
  incCGB:{name:"Incline close-grip bench press, 45°", grp:"Chest & triceps", ref:[["bench",.75],["incline",1.75]],
    cue:"Barbell, hands just inside shoulder width. Lower to the upper chest for a full 4 s, elbows at about 45°. Head stays on the bench.", swap:"Close-grip dumbbells on the same incline · Smith machine only if your shoulders complain"},
  cgb:{name:"Close-grip bench press", grp:"Chest & triceps", ref:[["bench",.9],["incCGB",1.15],["incline",2]],
    cue:"Hands about 35 cm apart, just inside shoulder width; any narrower only strains the wrists. Lower to the lower chest, elbows tucked, press without bouncing. Brace your heels into the floor.", swap:"Close-grip dumbbell press, palms facing"},
  dips:{name:"V-bar dips", grp:"Chest & triceps", signed:true,
    cue:"Stay upright so the triceps do the work. Go down only as far as your shoulders stay comfortable. Blank load means bodyweight, +5 a plate, −30 assistance on the machine. Pick an assistance you can keep for every set.", swap:"Assisted dip machine (log it as minus) · Close-grip bench press"},
  cgbDecl:{name:"Decline close-grip bench press, 30°", grp:"Chest & triceps", ref:[["cgb",1.05],["bench",.95],["incline",2]],
    cue:"Ankles locked in, hands just inside shoulder width, bar to the lower chest. Use a spotter or safety arms: you can't roll the bar off on a decline.", swap:"Flat close-grip bench press"},
  cgbDecl45:{name:"Decline close-grip bench press, 45°", grp:"Chest & triceps", ref:[["cgbDecl",1],["cgb",1.05],["bench",.95],["incline",2]],
    cue:"Steepest decline you have. Ten straight sets with 60 s rest, so set the safety arms and start light.", swap:"30° decline · Flat close-grip bench press"},
  decTri:{name:"Decline dumbbell triceps extension", grp:"Chest & triceps", ph:true,
    cue:"Palms facing each other. Only the elbows move; lower until the forearms meet the biceps, pause 1 s.", swap:"Flat dumbbell triceps extension"},
  halfPress:{name:"Seated half press in the rack", grp:"Shoulders", up:true, ref:[["ohp",1.1],["zpress",1.25]],
    cue:"Safety pins just below forehead height. Press from the pins to lockout, lower to the pins under control. Top half only.", swap:"Seated dumbbell press, top half"},
  frenchRope:{name:"Overhead rope extension", grp:"Chest & triceps",
    cue:"Low pulley, back to the stack, rope overhead. Upper arms still, deep stretch behind the head, ribs down.", swap:"Seated dumbbell overhead extension"},
  triEZ:{name:"Lying EZ-bar triceps extension", grp:"Chest & triceps",
    cue:"Elbows still and pointing up, bar to the hairline. Head fully supported on the bench.", swap:"Lying dumbbell extension"},
  /* biceps & forearms */
  scottPron:{name:"Scott curl, overhand barbell", grp:"Biceps & forearms", up:true,
    cue:"Preacher bench, palms down, triceps glued to the pad. Expect a light weight; the forearms give out first.", swap:"Overhand EZ-bar curl on the preacher bench"},
  scottEZ:{name:"Scott curl, EZ bar", grp:"Biceps & forearms", up:true, ref:[["scottBB",1],["bbCurl",.8]],
    cue:"Preacher bench, close underhand grip. Lower for the full 4 s almost to straight, without dropping into the bottom.", swap:"Barbell or dumbbell Scott curl"},
  incNeutCurl:{name:"Incline hammer curl, 45°", grp:"Biceps & forearms", up:true, ph:true,
    cue:"Lie back on a 45° bench, palms facing each other, upper arms hanging still.", swap:"Standing hammer curl"},
  bbCurl:{name:"Standing barbell curl", grp:"Biceps & forearms", up:true, ref:[["scottEZ",1.2]],
    cue:"Shoulder-width underhand grip, elbows at your sides. No swing from the back; if you need it, the bar is too heavy.", swap:"EZ-bar curl"},
  scottBB:{name:"Scott curl, close-grip barbell", grp:"Biceps & forearms", up:true, ref:[["scottEZ",1],["bbCurl",.8]],
    cue:"Preacher bench, underhand, hands slightly inside shoulder width. Ten sets here will make you sore even if you curl often, so start light.", swap:"EZ bar if your wrists object"},
  hammerInc:{name:"Incline hammer curl, 30°", grp:"Biceps & forearms", up:true, ph:true, ref:[["incNeutCurl",.95]],
    cue:"Flatter bench than before, so a longer stretch. Palms facing each other, squeeze 1 s at the top.", swap:"45° incline hammer curl"},
  zottman:{name:"Zottman curl on the Scott bench", grp:"Biceps & forearms", up:true, ph:true, ref:[["incNeutCurl",.7]],
    cue:"Curl up with palms up, turn them down at the top, lower palms down. The lowering is the hard part.", swap:"Seated Zottman curl"},
  scottDB:{name:"Scott curl, dumbbells", grp:"Biceps & forearms", up:true, ph:true, ref:[["scottBB",.42],["scottEZ",.42]],
    cue:"Both arms together on the preacher bench, palms up, elbows slightly inside shoulder width.", swap:"EZ-bar Scott curl"},
  bbCurlSeat:{name:"Seated barbell curl", grp:"Biceps & forearms", up:true, ref:[["bbCurl",.95]],
    cue:"Sitting removes the hip swing. Squeeze 1 s at the top.", swap:"Seated dumbbell curl"},
  hammerStand:{name:"Standing hammer curl", grp:"Biceps & forearms", up:true, ph:true, ref:[["hammerInc",1.1],["incNeutCurl",1.1]],
    cue:"Palms facing each other all the way, upper arms vertical, no lean back.", swap:"Rope hammer curl"},
  /* shoulders */
  thickPress:{name:"Standing thick-bar press", grp:"Shoulders", up:true, ref:[["ohp",.9],["zpress",1.05]],
    cue:"Standing overhead press with a thick bar or clip-on fat grips. Glutes tight, ribs down, head back to clear the bar and through at the top.", swap:"Normal barbell if there is no thick bar"},
  dbPressPro:{name:"Seated dumbbell press, palms forward", grp:"Shoulders", up:true, ph:true, ref:[["ohp",.4],["zpress",.46]],
    cue:"Back support on. Lower to ear height for 4 s, press up and slightly in.", swap:"Palms facing if your shoulders pinch"},
  ohp:{name:"Standing barbell press", grp:"Shoulders", up:true, ref:[["zpress",1.17]],
    cue:"Grip slightly wider than the shoulders. Glutes squeezed, lean back only enough to clear the chin, then head through.", swap:"Seated dumbbell press"},
  dbPressNeu:{name:"Seated dumbbell press, palms facing", grp:"Shoulders", up:true, ph:true, ref:[["dbPressPro",1.02],["ohp",.4],["zpress",.46]],
    cue:"The shoulder-friendliest press in the plan. Elbows slightly in front of the body.", swap:"Palms forward"},
  seatPress:{name:"Seated barbell press, to the front", grp:"Shoulders", up:true, book:"behind-the-neck press", ref:[["ohp",.95],["zpress",1.1]],
    cue:"Bar to the collarbones, back supported. The book uses a behind-the-neck press here; I moved the bar to the front because pressing behind the head pushes it forward, the exact posture you are correcting.", swap:"Behind-the-neck press, as in the book, only if you reach it with no pain and no head poke · Seated dumbbell press"},
  latSeat:{name:"Seated dumbbell lateral raise", grp:"Shoulders", up:true, ph:true,
    cue:"Sit on the end of a bench. Lead with the elbows to shoulder height, lower for 3 s.", swap:"Cable lateral raise"},
  thickSeat:{name:"Seated thick-bar press", grp:"Shoulders", up:true, ref:[["thickPress",1],["ohp",.9],["zpress",1.05]],
    cue:"Seated, thick bar or fat grips. Ten straight sets at 60 s rest: start lighter than feels sensible.", swap:"Normal barbell"},
  latEcc:{name:"Lateral raise, bent up, long down", grp:"Shoulders", up:true, ph:true, ref:[["latSeat",1]],
    cue:"Bend the elbows a little more to raise, then straighten slightly so the lowering is harder.", swap:"Seated lateral raise"},
  dbInc30:{name:"Incline dumbbell press, 30°", grp:"Chest & triceps", ph:true, ref:[["incline",.95],["bench",.4]],
    cue:"Deep stretch at the bottom, press up and together.", swap:"Incline barbell press"},
  dbDecl30:{name:"Decline dumbbell press, 30°", grp:"Chest & triceps", ph:true, ref:[["dbInc30",1.1],["incline",1.05],["bench",.44]],
    cue:"Ankles locked in, elbows slightly tucked, no bounce.", swap:"Flat dumbbell press"},
  /* back */
  chinClose:{name:"Chin-up, close underhand grip", pd:true, grp:"Back", up:true, ref:[["pulldown",.95]],
    cue:"Hands about 20 cm apart, palms toward you. Chest up to the bar, 4 s back to straight arms.", swap:"Real chin-ups once you can do every set with no help"},
  chinMed:{name:"Chin-up, shoulder-width underhand", pd:true, grp:"Back", up:true, ref:[["pulldown",1],["chinClose",1.05]],
    cue:"Palms toward you, shoulder width. Think of driving the elbows down and back.", swap:"Real chin-ups once you can do every set with no help"},
  chinNeu:{name:"Chin-up, close neutral grip", pd:true, grp:"Back", up:true, ref:[["chinClose",1.05],["pulldown",1]],
    cue:"V-handle, palms facing each other. The easiest grip on the shoulders.", swap:"Real chin-ups once you can do every set with no help"},
  pullWide:{name:"Pull-up, wide overhand grip", pd:true, grp:"Back", up:true, ref:[["pulldown",.9],["chinMed",.9]],
    cue:"Hands wider than the shoulders, palms away. Bar to the upper chest, never behind the neck.", swap:"Real pull-ups once you can do every set with no help"},
  chinLean:{name:"Lean-away chin-up, neutral grip", pd:true, grp:"Back", up:true, ref:[["chinNeu",.9],["chinMed",.85],["pulldown",.85]],
    cue:"Pull up, then push your body away from the handles and lower slowly. On the pulldown, lean back about 30° and pull to the chest. Very good for rounded shoulders.", swap:"Real lean-away chin-ups once you can do every set with no help"},
  rowMed:{name:"Seated cable row, medium neutral grip", grp:"Back", up:true, ref:[["cablerow",1.1]],
    cue:"Handle to the stomach, shoulder blades together, torso still. Keep your head in line with your body.", swap:"Chest-supported row"},
  rowWide:{name:"Seated cable row, wide grip", grp:"Back", up:true, ref:[["cablerow",1],["rowMed",.9]],
    cue:"Lift the chest to meet the bar and squeeze the shoulder blades. Chin tucked, don't let the head poke forward.", swap:"Seal row"},
  rowFace:{name:"Rope row to the forehead", grp:"Back", up:true, ref:[["facepull",1]],
    cue:"Seated at a low pulley, elbows high and out, rope to the forehead, squeeze 2 s. Your best posture exercise on this day.", swap:"Face pull"},
  rowDB:{name:"One-arm dumbbell row, palm in", grp:"Back", up:true, ph:true, side:true, ref:[["csrow",1.15],["sealrow",1.15]],
    cue:"Hand and knee on the bench, back flat. Row to the hip, no twist.", swap:"One-arm cable row"},
  rowDBout:{name:"One-arm dumbbell row, elbow out", grp:"Back", up:true, ph:true, side:true, ref:[["csrow",.9],["sealrow",.9],["rowDB",.8]],
    cue:"Same support, palm facing back, elbow out at about 60°. Row to the chest and squeeze 1 s: upper back and rear delts.", swap:"Wide-grip cable row"},
  /* legs: custom day. Ids match the old log, so history carries over */
  squat:{name:"Back squat", grp:"Quads", ref:[["fsquat",1.15]],
    cue:"Sit between the hips, thighs to parallel or below, no bounce. Eyes a few metres ahead on the floor.", swap:"Safety-bar squat · Hack squat"},
  fsquat:{name:"Front squat", grp:"Quads", ref:[["squat",.82]],
    cue:"Elbows high, torso upright. Easier on the lower back the day before Torso.", swap:"Goblet squat · Safety-bar squat"},
  hack:{name:"Hack squat", grp:"Quads",
    cue:"Feet mid-platform, deep, lower back flat on the pad.", swap:"Pendulum squat · Leg press"},
  legpress:{name:"Leg press", grp:"Quads",
    cue:"Feet a little high for more glute. Stop before the hips roll off the pad.", swap:"Hack squat"},
  legext:{name:"Leg extension", grp:"Quads", up:true,
    cue:"Full lockout, 1 s squeeze, slow down.", swap:"Sissy squat holding a post"},
  rdl:{name:"Romanian deadlift", grp:"Glutes & hamstrings",
    cue:"Push the hips back, bar close to the legs, stop when the back wants to round.", swap:"Dumbbell Romanian deadlift"},
  tbdl:{name:"Trap-bar deadlift", grp:"Glutes & hamstrings", up:true, ref:[["cdl",1.1]],
    cue:"Push the floor away, chin tucked, reset every rep.", swap:"Conventional deadlift"},
  hipthrust:{name:"Barbell hip thrust", grp:"Glutes & hamstrings", up:true, ref:[["smithht",1]],
    cue:"Chin tucked, ribs down, full lockout, hold 1 s.", swap:"Hip-thrust machine"},
  smithht:{name:"Smith-machine hip thrust", grp:"Glutes & hamstrings", up:true, ref:[["hipthrust",1]],
    cue:"Same as the barbell version, without the balance.", swap:"Barbell hip thrust"},
  bss:{name:"Bulgarian split squat", grp:"Quads", ph:true, side:true, ref:[["lunge",.9]],
    cue:"Back foot on a bench, front heel down, slight forward lean.", swap:"Split squat with both feet on the floor"},
  lunge:{name:"Dumbbell walking lunge", grp:"Quads", ph:true, side:true, ref:[["bss",1.1]],
    cue:"Long steps, back knee kisses the floor, torso tall.", swap:"Reverse lunge"},
  stepup:{name:"Dumbbell step-up", grp:"Quads", ph:true, side:true, ref:[["lunge",.8]],
    cue:"Box at knee height. The top leg does everything; the back foot just hangs.", swap:"Bulgarian split squat"},
  ffess:{name:"Front-foot-elevated split squat", grp:"Quads", ph:true, side:true, ref:[["bss",1],["lunge",.9]],
    cue:"Front foot on a 10 cm plate, sink straight down for a long hip stretch.", swap:"Bulgarian split squat"},
  revlunge:{name:"Dumbbell reverse lunge", grp:"Quads", ph:true, side:true, ref:[["lunge",1]],
    cue:"Step back, not forward: kinder to the knees. Drive up through the front heel.", swap:"Walking lunge"},
  legcurl:{name:"Seated leg curl", grp:"Glutes & hamstrings", up:true, ref:[["lycurl",1.05]],
    cue:"Thigh pad tight, curl hard, 3 s back.", swap:"Lying leg curl"},
  lycurl:{name:"Lying leg curl", grp:"Glutes & hamstrings", up:true, ref:[["legcurl",.92]],
    cue:"Hips pressed down, toes pointed, 3 s down.", swap:"Seated leg curl"},
  nordic:{name:"Nordic curl, lowering only", grp:"Glutes & hamstrings", signed:true,
    cue:"Heels anchored, hips straight, lower as slowly as you can, catch with the hands, push back up.", swap:"Lying leg curl"},
  pullthru:{name:"Cable pull-through", grp:"Glutes & hamstrings", up:true,
    cue:"Back to the low pulley, rope between the legs. Hinge, then snap the hips through and squeeze.", swap:"Kettlebell swing"},
  backext:{name:"45° back extension", grp:"Glutes & hamstrings", up:true, signed:true,
    cue:"Round the upper back slightly and drive with the glutes. Hold a plate when bodyweight gets easy.", swap:"Reverse hyper"},
  adduct:{name:"Hip adduction machine", grp:"Inner & outer hip", up:true,
    cue:"Start wide, squeeze the knees together 1 s, open slowly.", swap:"Cable adduction · Copenhagen plank"},
  abduct:{name:"Hip abduction machine", grp:"Inner & outer hip", up:true,
    cue:"Lean slightly forward, push the knees out, 1 s hold.", swap:"Band side walks"},
  calfA:{name:"Standing calf raise", grp:"Calves", up:true,
    cue:"Full stretch, 1 s pause at the bottom, full squeeze.", swap:"Leg-press calf raise"},
  calfC:{name:"Seated calf raise", grp:"Calves", up:true,
    cue:"Bent knees shift the work to the deeper calf muscle. Pause at the bottom.", swap:"Standing calf raise"},
  lpcalf:{name:"Leg-press calf raise", grp:"Calves", up:true,
    cue:"Balls of the feet on the edge, knees straight but not locked.", swap:"Standing calf raise"},
  slcalf:{name:"Single-leg calf raise", grp:"Calves", up:true, ph:true, side:true,
    cue:"On a step, dumbbell on the working side, other hand on a support.", swap:"Standing calf raise"},
  /* neck: last, as the book asks of corrective work */
  neckhold:{name:"Chin-tuck head hold", grp:"Neck & posture", hold:true, signed:true, neck:true,
    cue:"Face up on a bench. Double chin, head 2–3 cm up, hold. A 1.25 kg plate on a towel once every hold reaches 60 s. Stop when the chin pokes forward.", swap:"Seated chin tuck against a wall"},
  headlift:{name:"Prone head lift", grp:"Neck & posture", neck:true, up:true, signed:true,
    cue:"Face down, head past the bench, 1.25–2.5 kg plate on the back of the head if it feels easy. Chin tucked, hold 2 s.", swap:"Band chin tuck"},
  wy:{name:"Incline W-to-Y raise", grp:"Neck & posture", neck:true, up:true, signed:true,
    cue:"Chest on an incline bench, thumbs up, W then Y, hold 2 s. Shoulder blades down.", swap:"Wall slide with lift-off"}
};
Object.keys(E).forEach(k => { E[k].step = E[k].ph ? 1 : 2.5; });

/* slot: id, tag, sets, low, high, tempo, rest. Tag letter groups lifts; same letter + number = alternate. */
const S = (id, tag, sets, lo, hi, tempo, rest) => Object.assign({id:id}, E[id], {tag:tag, sets:sets, lo:lo, hi:hi, tempo:tempo, rest:rest, main:(tag[0] === "A" || tag[0] === "B") && sets >= 5});
const RX = {
  A:[
    [S("incCGB","A1",5,8,10,"4010",90), S("scottPron","A2",5,8,10,"4010",90), S("cgb","B1",5,8,10,"4010",90), S("scottEZ","B2",5,8,10,"4010",90)],
    [S("dips","A1",5,6,8,"4010",100), S("incNeutCurl","A2",5,6,8,"4010",100), S("cgbDecl","B1",5,6,8,"4010",100), S("bbCurl","B2",5,6,8,"4010",100)],
    [S("cgb","A1",10,10,10,"4010",90), S("scottBB","A2",10,10,10,"4010",90), S("decTri","B1",3,10,12,"3110",60), S("hammerInc","B2",3,10,12,"3011",60)],
    [S("dips","A1",10,6,6,"4010",100), S("bbCurl","A2",10,6,6,"4010",100), S("halfPress","B1",3,6,8,"2210",75), S("zottman","B2",3,6,8,"3010",75)],
    [S("cgbDecl45","A",10,10,10,"4010",60), S("scottDB","B",10,10,10,"4010",60), S("frenchRope","C1",3,10,12,"3110",45), S("bbCurlSeat","C2",3,10,12,"3011",45)],
    [S("cgb","A",10,6,6,"4010",90), S("scottEZ","B",10,6,6,"4010",90), S("triEZ","C1",3,6,8,"3010",60), S("hammerStand","C2",3,6,8,"3010",60)]
  ],
  T:[
    [S("thickPress","A1",5,8,10,"4010",90), S("chinClose","A2",5,8,10,"4010",90), S("dbPressPro","B1",5,8,10,"4010",90), S("rowMed","B2",5,8,10,"4010",90)],
    [S("ohp","A1",5,6,8,"4010",100), S("chinMed","A2",5,6,8,"4010",100), S("dbPressNeu","B1",5,6,8,"4010",100), S("rowWide","B2",5,6,8,"4010",100)],
    [S("seatPress","A1",10,10,10,"4010",90), S("chinNeu","A2",10,10,10,"4010",90), S("latSeat","B1",3,10,12,"3010",60), S("rowFace","B2",3,10,12,"2012",60)],
    [S("ohp","A1",10,6,6,"4010",100), S("chinMed","A2",10,6,6,"4010",100), S("dbInc30","B1",3,6,8,"3010",75), S("rowDB","B2",3,6,8,"2010",75)],
    [S("thickSeat","A",10,10,10,"4010",60), S("pullWide","B",10,10,10,"4010",60), S("latEcc","C1",3,10,12,"3010",45), S("rowDBout","C2",3,10,12,"3011",45)],
    [S("ohp","A",10,6,6,"4010",90), S("chinLean","B",10,6,6,"4010",90), S("dbDecl30","C1",3,6,8,"3010",60), S("rowDB","C2",3,6,8,"3010",60)]
  ],
  L:[
    [S("squat","A",4,8,10,"3010",150), S("rdl","B",3,8,10,"3010",120), S("legpress","C",3,12,15,"3010",120), S("bss","D1",3,10,12,"2010",60), S("legcurl","D2",3,10,12,"3011",60), S("adduct","E1",2,12,15,"2011",45), S("calfA","E2",3,12,15,"2111",45)],
    [S("fsquat","A",4,6,8,"3010",180), S("hipthrust","B",4,8,10,"2011",120), S("lunge","C",3,8,10,"2010",90), S("lycurl","D1",3,8,10,"3011",60), S("legext","D2",3,10,12,"3011",60), S("abduct","E1",2,12,15,"2011",45), S("calfC","E2",3,10,12,"2111",45)],
    [S("hack","A",3,10,12,"3010",120), S("tbdl","B",3,8,10,"2010",150), S("stepup","C",3,10,12,"2010",90), S("legcurl","D1",3,12,15,"3011",60), S("pullthru","D2",3,12,15,"2011",60), S("adduct","E1",2,12,15,"2011",45), S("lpcalf","E2",3,15,20,"2111",45)],
    [S("squat","A",4,6,8,"3010",180), S("rdl","B",3,6,8,"3010",150), S("smithht","C",3,8,10,"2011",120), S("ffess","D1",3,8,10,"3010",60), S("nordic","D2",3,4,6,"5010",60), S("abduct","E1",2,12,15,"2011",45), S("calfA","E2",3,8,10,"2111",45)],
    [S("fsquat","A",3,8,10,"3010",150), S("hipthrust","B",3,10,12,"2011",120), S("legpress","C",3,12,15,"3010",120), S("revlunge","D1",3,10,12,"2010",60), S("lycurl","D2",3,12,15,"3011",60), S("adduct","E1",2,12,15,"2011",45), S("calfC","E2",3,15,20,"2111",45)],
    [S("tbdl","A",4,5,6,"2010",180), S("hack","B",3,6,8,"3010",150), S("bss","C",3,6,8,"3010",90), S("legcurl","D1",3,8,10,"3011",60), S("backext","D2",3,10,12,"2011",60), S("abduct","E1",2,12,15,"2011",45), S("slcalf","E2",3,8,10,"2111",45)]
  ]
};
const NECK = [S("neckhold","N1",2,30,60,"",30), S("headlift","N2",2,10,15,"2012",30), S("wy","N3",2,10,15,"2012",30)];
const TOTAL = 54;
const GROUP_ORDER = ["Chest & triceps","Biceps & forearms","Shoulders","Back","Quads","Glutes & hamstrings","Inner & outer hip","Calves","Neck & posture"];
/* names for sessions logged before this program */
const OLD_NAMES = {zpress:"Barbell Z-press", pullup:"Pull-up", inclsmith:"Incline Smith press", cablerow:"Wide-grip cable row", latSide:"Side-lying lateral raise", inclfly:"Incline dumbbell fly", rdcable:"Cable rear-delt fly", cdl:"Conventional deadlift", ccrunch:"Cable crunch", latM:"Machine lateral raise", bench:"Barbell bench press", sealrow:"Seal row", deficitpu:"Deficit push-up", rearraise:"Incline rear-delt raise", xover:"Cable crossover", luraise:"Lu raise", farmer:"Farmer carry", abwheel:"Ab-wheel rollout"};
const OLD_TYPES = {LA:"Lower A", UA:"Upper A", LB:"Lower B", UB:"Upper B", TL:"Test lower", TU:"Test upper"};
