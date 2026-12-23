// The Jiu Jitsu course outline. Each lesson names the move files it teaches
// (scripts/jiu_jitsu/moves/<id>.json); build.mjs turns this into lesson JSON.
// `cards` lessons are flash card reviews of the moves listed.

export const COURSE = {
  slug: 'jiu-jitsu',
  title: 'Jiu Jitsu: White Belt',
  description: 'Moving pictures for every white belt basic: where your hands, knees and hips go, and what to do when you are stuck.',
}

const text = md => ({ type: 'text', md })
const quiz = (question, choices, answer, explain) => ({ type: 'quiz', question, choices, answer, explain })

export const LESSONS = [
  { title: 'Welcome to the Mat',
    intro: 'Jiu jitsu is the art of using smart moves instead of big muscles. In this course **you are always the blue one**. Your partner is red.\n\nYou can drag any picture to turn it. Tap **Top view** to look from above.',
    before: [
      text('## Mat rules\n\n- Bow or fist bump your partner. You are a team.\n- Listen when the coach talks.\n- Go slow. Smooth beats fast.\n- Clean gi, short nails, no shoes on the mat.\n- Jiu jitsu is for class. Never use it to hurt someone.'),
      quiz('What matters most with a partner?', ['Winning every time', 'Keeping each other safe', 'Going as fast as you can'], 1, 'Your partner helps you learn, so you keep each other safe.'),
    ],
    moves: ['tap'],
    after: [text('## Tapping is smart\n\nEveryone taps. Black belts tap. A tap just means "you got me, let us go again."\n\n**Tap early. Tap often.**')] },
  { title: 'Falling Safely', intro: 'Before you learn to throw, you learn to fall. A good fall keeps your head off the mat and spreads the bump out.', moves: ['back-breakfall', 'side-breakfall'] },
  { title: 'Stand Up in Base', intro: 'Getting up the smart way keeps you balanced and keeps your eyes on your partner the whole time.', moves: ['technical-standup', 'stance', 'combat-base'] },
  { title: 'The Shrimp', intro: 'The shrimp is the most important move in jiu jitsu. It moves **your hips away** to make space. You will use it in almost every escape.', moves: ['shrimp'] },
  { title: 'The Bridge', intro: 'The bridge lifts your hips to knock a partner off balance. It is the engine of your first escape.', moves: ['bridge'] },
  { title: 'Rolling', intro: 'A safe roll goes over your **shoulder**, never over your head or neck.', moves: ['forward-roll', 'back-roll'] },
  { title: 'The Map, Part 1: Guards', intro: 'Jiu jitsu has a map of positions. If you know where you are on the map, you know your job.\n\nFirst stop: the **guards**. On your back with your legs between you and your partner is a good place to be.', moves: ['pos-closed-guard', 'pos-half-guard'] },
  { title: 'The Map, Part 2: Pins', intro: 'When someone gets past your legs, they can pin you. Here are the three big pins. For each one, learn what the top person wants and what your first job is on the bottom.', moves: ['pos-side-control', 'pos-knee-on-belly', 'pos-mount'] },
  { title: 'The Map, Part 3: The Back', intro: 'The back is the strongest spot on the whole map for the person behind. Turtle is a little shell you never stay in for long.', moves: ['pos-back-mount', 'pos-turtle'],
    after: [
      text('## The ladder\n\nFrom best to worst for the person on top or behind:\n\n1. **Back** (4 points)\n2. **Mount** (4 points)\n3. **Knee on belly** (2 points)\n4. **Side control** (passing the guard is 3 points)\n5. **Half guard**\n6. **Closed guard** (here the bottom person can attack too)\n\nA takedown is 2 points. A sweep is 2 points.\n\nOn the bottom, your plan is to climb down the ladder: get back to guard.'),
      quiz('Which spot is best for the person on top?', ['Inside closed guard', 'Side control', 'Mount'], 2, 'Mount is higher on the ladder and scores 4 points.'),
    ] },
  { title: 'Stay Safe on the Bottom', intro: 'Three rules keep you safe when you are underneath. Coaches say them every single class.\n\n1. **Elbows in.**\n2. **Get on your side.**\n3. **Frame, then move your hips.**', moves: ['concept-elbows-in', 'concept-on-your-side', 'concept-frame'] },
  { title: 'Review Cards: Basics and Positions', cards: ['tap', 'shrimp', 'bridge', 'technical-standup', 'pos-closed-guard', 'pos-half-guard', 'pos-side-control', 'pos-knee-on-belly', 'pos-mount', 'pos-back-mount', 'pos-turtle', 'concept-elbows-in'] },
  { title: 'Escape the Mount 1: Trap and Roll', intro: 'Someone is sitting on you. This is the first escape every white belt learns. You trap one side so they cannot catch themselves, then you bridge.', moves: ['trap-and-roll'] },
  { title: 'Escape the Mount 2: Elbow and Knee', intro: 'If your partner is too heavy to roll, or they post a hand, you slide out the side instead. This one uses your shrimp.', moves: ['elbow-knee-escape'] },
  { title: 'Escape Side Control', intro: 'Your partner is lying across your chest. Do not push with your arms. Frame, make space with your hips, and put your knee back in.', moves: ['side-control-escape', 'side-control-to-knees'] },
  { title: 'Escape the Back', intro: 'Someone is on your back. Job one is always the same: **protect your neck**. Then get your back to the mat.', moves: ['back-escape'] },
  { title: 'Escape a Headlock', intro: 'A headlock is the most common grab outside of class. Stay calm. You have an answer on the ground and standing.', moves: ['headlock-escape', 'standing-headlock-defense'] },
  { title: 'Review Cards: Escapes', cards: ['trap-and-roll', 'elbow-knee-escape', 'side-control-escape', 'side-control-to-knees', 'back-escape', 'headlock-escape', 'standing-headlock-defense'] },
  { title: 'Closed Guard: Break Their Posture', intro: 'In closed guard you are on your back, but you are the one in charge. Your first job is to pull your partner down so they cannot sit tall.', moves: ['guard-break-posture'] },
  { title: 'Scissor Sweep', intro: 'A sweep takes you from the bottom to the top. The scissor sweep works when your partner is kneeling in your guard.', moves: ['scissor-sweep'] },
  { title: 'Hip Bump Sweep', intro: 'When your partner sits back tall in your guard, sit up with them and bump them over.', moves: ['hip-bump-sweep'] },
  { title: 'Half Guard and Keeping Your Guard', intro: 'Half guard means you caught one leg. Keeping your guard means your knees and feet stay between you and your partner.', moves: ['half-guard-recover', 'guard-retention'] },
  { title: 'Inside Their Guard: Posture', intro: 'Now you are the one on top, inside your partner\'s closed guard. Before anything else, sit tall and keep your arms safe.', moves: ['concept-posture', 'guard-posture'] },
  { title: 'Open the Guard', intro: 'You cannot pass legs that are locked around you. First you open them.', moves: ['guard-open', 'guard-open-kneeling'] },
  { title: 'Pass the Guard', intro: 'Passing means getting around the legs to a pin. Passing the guard is worth 3 points.', moves: ['knee-cut-pass', 'toreando-pass'] },
  { title: 'Review Cards: Guard', cards: ['guard-break-posture', 'scissor-sweep', 'hip-bump-sweep', 'half-guard-recover', 'guard-retention', 'guard-posture', 'guard-open', 'guard-open-kneeling', 'knee-cut-pass', 'toreando-pass'] },
  { title: 'Stay on Top', intro: 'Getting a pin is half the job. Keeping it is the other half. Control comes before any attack.', moves: ['hold-mount', 'hold-side-control', 'side-to-mount'] },
  { title: 'Take the Back', intro: 'The back is the top of the ladder. Learn the seatbelt grip and the hooks that keep you there.', moves: ['take-the-back'] },
  { title: 'Arm Locks: Americana and Kimura', intro: 'A submission is a hold that makes your partner tap.\n\n**The rules for every submission:** get control first. Go slowly. Stop the moment they tap. Only in class, with a coach.', moves: ['americana', 'kimura'] },
  { title: 'The Armbar', intro: 'The armbar straightens the arm. Same rules as always: control first, slow, and let go the moment they tap.', moves: ['armbar-mount', 'armbar-guard'] },
  { title: 'Chokes', intro: 'A choke works fast, so you must be extra careful. **Squeeze slowly and let go the moment your partner taps.** Never practice chokes without a coach.', moves: ['rear-naked-choke', 'cross-collar-choke'] },
  { title: 'Takedowns 1: Grips, Balance and Sprawl', intro: 'Every match starts standing. Learn how to hold on, how to stay balanced, and how to stop a shot at your legs.', moves: ['grips-and-balance', 'sprawl', 'pull-guard'] },
  { title: 'Takedowns 2: Bring Them Down', intro: 'Three classic ways to take a partner to the mat. A takedown is worth 2 points. Always help your partner land safely.', moves: ['double-leg', 'osoto-gari', 'hip-throw'] },
  { title: 'Review Cards: On Top and Attacks', cards: ['hold-mount', 'hold-side-control', 'side-to-mount', 'take-the-back', 'americana', 'kimura', 'armbar-mount', 'armbar-guard', 'rear-naked-choke', 'cross-collar-choke', 'sprawl', 'double-leg', 'osoto-gari', 'hip-throw'] },
  { title: 'The Big Cheat Sheet',
    intro: 'Every "What do I do when..." card in one place. Come back to this lesson any time, like before class.',
    cards: ['tap', 'pos-mount', 'trap-and-roll', 'elbow-knee-escape', 'pos-side-control', 'side-control-escape', 'pos-back-mount', 'back-escape', 'headlock-escape', 'pos-closed-guard', 'guard-break-posture', 'scissor-sweep', 'hip-bump-sweep', 'pos-half-guard', 'half-guard-recover', 'guard-posture', 'guard-open', 'knee-cut-pass', 'hold-mount', 'take-the-back', 'sprawl', 'double-leg'],
    after: [text('## Where this comes from\n\nThese moves follow what coaches teach white belts and kids: the Gracie kids fundamentals, Gracie Barra and Gracie Combatives basics, Stephan Kesting\'s Grapplearts guides, and the IBJJF rule book for what is legal for kids.\n\nEvery school does things a little differently. **Your coach is the boss.** If your coach shows a move another way, do it the coach\'s way.')] },
]
