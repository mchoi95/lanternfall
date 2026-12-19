// "The Second Dimming" — the campaign through Caeldor.
// Story text is shown as illuminated manuscript pages. *word* = rubric.
import { foeDeck } from './decks.js';

const OR = '#e3b443', ARG = '#ece6d6', AZ = '#1d3a8f', GU = '#a3201c', VT = '#1f6a2e', SA = '#16110e', PU = '#5e2e7e';

export const CHAPTERS = [
  { id: 'prologue', title: 'Prologue', name: 'The Bell at Vell', faction: 'gloam', region: 'The Free Lands', music: 'map' },
  { id: 'aurel', title: 'Chapter I', name: 'The Bells of Aurel', faction: 'concord', region: 'Aurel', music: 'concord' },
  { id: 'wyrdwood', title: 'Chapter II', name: 'Under the Briarwall', faction: 'thornwood', region: 'The Wyrdwood', music: 'thornwood' },
  { id: 'emberwall', title: 'Chapter III', name: 'The Burning Pass', faction: 'cinder', region: 'The Emberwall', music: 'cinder' },
  { id: 'bay', title: 'Chapter IV', name: 'The Falling Tide', faction: 'drowned', region: 'The Bay of Glass', music: 'drowned' },
  { id: 'finale', title: 'The Last Chapter', name: 'The Lampless King', faction: 'gloam', region: 'The Risen Heartshard', music: 'gloam' },
];

const GLOAM_POOL = ['g_gloamling', 'g_revenant', 'g_knight', 'g_shade', 'g_snuff', 'g_longdusk'];
const gloamDeck = (seed, extra = []) => foeDeck('neutral', 2, seed, [...extra, 'g_gloamling', 'g_gloamling', 'g_revenant', 'g_revenant', 'g_knight', 'g_shade', 'g_snuff'], GLOAM_POOL);

// x,y = position on the campaign map (0..1000 × 0..1400 map space)
export const BATTLES = [
  {
    id: 'b0', chapter: 'prologue', x: 470, y: 700, title: 'The Bell at Vell',
    foe: { name: 'Shadowless Brigands', title: 'Gloam-Touched Outlaws', faction: 'neutral', sigil: 'gloam', hp: 16, level: 'squire', arms: { field: '#2a2230', division: 'per-bend', field2: '#4a3a50', charge: 'evil-eyes', tincture: '#c8c0e0' } },
    deck: () => gloamDeck(11),
    intro: [
      'The bell of Vell is still ringing when you wake in the ditch beside the road. There is no one left to ring it. Every door in the village stands open, and every hearth is cold, and your right hand is on fire.',
      'No — not fire. A sliver of the *Lantern*, no longer than a finger, burns in your palm without burning you. Its light is the only light for a mile. And something in the dark has noticed it.',
      'Figures step onto the road. They have swords, and faces, and no shadows at all.',
    ],
    outro: ['The brigands come apart like smoke in wind. Where they stood, the frost on the road has melted in the shape of your light. Far to the west, the bells of Aurel have begun to toll. They have heard of you already.'],
    reward: { gold: 60, packs: ['realm'] },
    tutorial: true,
  },
  // ───────── Chapter I: Aurel
  {
    id: 'b1', chapter: 'aurel', x: 230, y: 560, title: 'The Pilgrim Road',
    foe: { name: 'Mother Maudry', title: 'Abbess of the Penitents', faction: 'concord', hp: 20, level: 'squire', arms: { field: ARG, division: 'chief', field2: AZ, charge: 'kneeling', tincture: AZ } },
    deck: () => foeDeck('concord', 1, 101),
    intro: [
      'The pilgrim road to *Solenne* is lined with the ash-browed and the barefoot: Penitents, walking to the Great Window to beg the Lamplighter\'s forgiveness for the Dimming.',
      'Mother Maudry sees the light in your hand from a furlong off. She falls to her knees, then rises with a look you do not like. "A Lanternbearer, walking free. That light belongs to the Window, child. Come with us — or we will carry you."',
    ],
    outro: ['Maudry\'s Penitents part before you, weeping. "The Hierarch will send the Gilded Sun," she says. "They will not ask."'],
    reward: { gold: 70 },
  },
  {
    id: 'b2', chapter: 'aurel', x: 170, y: 430, title: 'The Toll of Saint-Ombre',
    foe: { name: 'Ser Godric of Saint-Ombre', title: 'Knight of the Gilded Sun', faction: 'concord', hp: 22, level: 'squire', arms: { field: AZ, division: 'per-pale', field2: OR, charge: 'lion', tincture: GU } },
    deck: () => foeDeck('concord', 1, 102, ['c_bannerknight', 'c_bannerknight']),
    intro: [
      'The bridge at Saint-Ombre is held by a single knight in azure and gold, his visor up, his sword across his knees. He has been waiting for you since dawn.',
      '"I am charged by the Hierarch to escort you to Solenne," says *Ser Godric*. "I would prefer to do it courteously. I am prepared to do it otherwise."',
    ],
    outro: ['Godric yields his sword hilt-first. "You fight like one of us," he says, troubled. "Go on, then. But Anselm waits at the Inquest, and Anselm is not courteous."'],
    reward: { gold: 80 },
  },
  {
    id: 'b3', chapter: 'aurel', x: 270, y: 330, title: 'The Glass Inquest',
    foe: { name: 'Inquisitor Anselm', title: 'Keeper of the Glass Inquest', faction: 'concord', hp: 24, level: 'sergeant', arms: { field: SA, division: 'saltire', field2: ARG, charge: 'all-seeing-eye', tincture: OR } },
    deck: () => foeDeck('concord', 2, 103, ['c_inquisitor', 'c_inquisitor', 'c_judgement']),
    intro: [
      'In the crypt beneath the Inquest, heretics are held up to a window of black glass. If the light passes through them, they may live.',
      '*Anselm* turns your hand over in his and studies the shard with something like hunger. "Ondine\'s own light," he breathes. "Not dimmed. Not dimming. Do you know what the Hierarch would give for you? Do you know what I would?"',
    ],
    outro: ['The black window cracks from corner to corner. Above you, every bell in Solenne begins to ring at once, and the doors of the cathedral open of their own accord.'],
    reward: { gold: 90, packs: ['concord'] },
  },
  {
    id: 'b4', chapter: 'aurel', x: 150, y: 200, title: 'Before the Great Window', boss: true,
    foe: { name: 'Saint-Warden Ysabeau', title: 'Champion of the Gilded Throne', faction: 'concord', hp: 28, level: 'knight', arms: { field: AZ, division: 'quarterly', field2: OR, charge: 'heraldic-sun', tincture: ARG } },
    deck: () => foeDeck('concord', 2, 104, ['c_ondine', 'c_griffin', 'c_seraph', 'c_dawnfire']),
    intro: [
      'The *Great Window* of Solenne fills the whole east end of the cathedral: one hundred and forty panes, each holding a shard, each guarded by a knight. Half of them are grey as ash.',
      'Before it stands *Ysabeau*, Saint-Warden of the Concord, in armour enamelled with the arms of every Hierarch since Ondine. "The Window is dying, Bearer. Your shard would wake it. Give it freely and you will be a saint. Refuse, and you will be a relic."',
    ],
    outro: [
      'Ysabeau kneels in the coloured light. "Then go south," she says. "Find out who is drinking the light. And if the Lantern can be relit — relight it."',
      'As you leave Solenne, a grey pane in the Great Window flickers, once, and burns blue.',
    ],
    reward: { gold: 150, packs: ['concord', 'realm'], card: 'c_ondine' },
  },
  // ───────── Chapter II: the Wyrdwood
  {
    id: 'b5', chapter: 'wyrdwood', x: 430, y: 520, title: 'The Briarwall',
    foe: { name: 'Reeve Thorncallow', title: 'Gatekeeper of the Briarwall', faction: 'thornwood', hp: 24, level: 'sergeant', arms: { field: VT, division: 'chevron', field2: OR, charge: 'thorny-vine', tincture: '#5a3418' } },
    deck: () => foeDeck('thornwood', 2, 201),
    intro: [
      'The *Briarwall* is forty miles of living thorn, as high as a church and as old as a grudge. It was raised after the Thornfire, and it does not open for anyone who smells of Aurel.',
      'You smell of Aurel. *Reeve Thorncallow* looks at the light in your hand, then at the cathedral dust on your boots. "Bearer or not," he says, "the Oath is the Oath."',
    ],
    outro: ['The thorns draw back, slowly and with evident reluctance. "The Queen will want to see you," Thorncallow admits. "Whether she wants you to see her is another matter."'],
    reward: { gold: 90 },
  },
  {
    id: 'b6', chapter: 'wyrdwood', x: 520, y: 430, title: 'Hounds of the Antlered Court',
    foe: { name: 'Yrsa Hound-Mother', title: 'Mistress of the Wild Hunt', faction: 'thornwood', hp: 26, level: 'sergeant', arms: { field: '#2a4a1e', division: 'per-fess', field2: '#7a4a1c', charge: 'wolf-head', tincture: ARG } },
    deck: () => foeDeck('thornwood', 2, 202, ['t_wildhunt', 't_wildhunt', 't_huntress', 't_huntress']),
    intro: [
      'Under the eaves of the Wyrdwood the light is green and gold and moving, and somewhere ahead of you the horn of the Wild Hunt is blowing.',
      '*Yrsa* rides a wolf the size of a pony, and her pack runs at her heels. "The Queen says bring the Bearer," she calls. "She did not say whole."',
    ],
    outro: ['Yrsa\'s wolves lie down in the bracken and pant. She laughs, delighted. "Oh, the Queen will like you. Come — the Burned Grove is on the way, and Ashroot has been waiting a hundred and sixty years to meet someone like you."'],
    reward: { gold: 100 },
  },
  {
    id: 'b7', chapter: 'wyrdwood', x: 600, y: 330, title: 'The Burned Grove',
    foe: { name: 'Old Ashroot', title: 'Last Druid of the Thornfire', faction: 'thornwood', hp: 26, level: 'knight', arms: { field: SA, division: 'plain', field2: SA, charge: 'burning-tree', tincture: '#e07a2a' } },
    deck: () => foeDeck('thornwood', 2, 203, ['t_lanterntree', 't_lanterntree', 't_colossus']),
    intro: [
      'Here the Gilded Sun came with axes and fire in *141 A.L.*, to fell the Lanterntrees. The stumps still glow faintly, three centuries later, like coals that will not go out.',
      '*Old Ashroot* was a sapling then. He is a tree now, more or less. "Your light," he creaks. "It would wake them. It would wake them all. Plant it here, Bearer. Plant yourself here, if need be."',
    ],
    outro: ['Ashroot sighs, a long sound like wind in leaves. "Not here, then. But somewhere." One of the glowing stumps puts out a single green shoot.'],
    reward: { gold: 100, packs: ['thornwood'] },
  },
  {
    id: 'b8', chapter: 'wyrdwood', x: 520, y: 200, title: 'The Antler Throne', boss: true,
    foe: { name: 'Maelis, the Antler Queen', title: 'Voice of Hethra', faction: 'thornwood', hp: 30, level: 'knight', arms: { field: VT, division: 'bordure', field2: OR, charge: 'stag-head', tincture: OR } },
    deck: () => foeDeck('thornwood', 3, 204, ['t_maelis', 't_stag', 't_seasons', 't_hethra']),
    intro: [
      'The Antler Throne is a living oak, grown into the shape of a chair over nine hundred years. *Maelis* sits in it crowned with the antlers of the stag that carried her out of the Thornfire as a child.',
      '"The Concord would put your light in a window," she says. "The Margraves would put it in a sword. I would put it in the earth, where the Lantern is growing back. Hethra has waited three hundred years. She can wait for you to lose."',
    ],
    outro: [
      'The Antler Queen bows her head — a small thing, from her, and a great one. "The Lanterntrees are dying too, Bearer. Not of winter. Of hunger. Something under the world is drinking from their roots."',
      '"Go north. The dragons have always known more than they say."',
    ],
    reward: { gold: 160, packs: ['thornwood', 'realm'], card: 't_maelis' },
  },
  // ───────── Chapter III: the Emberwall
  {
    id: 'b9', chapter: 'emberwall', x: 760, y: 560, title: 'The Burning Pass',
    foe: { name: 'Kael Ash-Reaver', title: 'Warden of the Burning Pass', faction: 'cinder', hp: 26, level: 'knight', arms: { field: GU, division: 'per-bend', field2: SA, charge: 'crossed-axes', tincture: OR } },
    deck: () => foeDeck('cinder', 2, 301, ['k_berserker', 'k_berserker']),
    intro: [
      'The road into the Emberwall climbs through black rock that is warm to the touch. Ash falls like grey snow. At the head of the pass, the fortress of the Reavers squats over the road like a toad.',
      '*Kael* does not ask your name. "Margravine wants the Bearer," he says. "Margravine didn\'t say why. I didn\'t ask. That\'s how you live to be old up here."',
    ],
    outro: ['Kael picks himself up and spits ash. "Hollowpeak, then," he says. "You\'ve earned the walk. Whether you\'ll earn the walk back down is the Margravine\'s business."'],
    reward: { gold: 100 },
  },
  {
    id: 'b10', chapter: 'emberwall', x: 840, y: 440, title: 'The Forge of Hollowpeak',
    foe: { name: 'Brunhild Forge-Thane', title: 'Mistress of Pactsteel', faction: 'cinder', hp: 26, level: 'knight', arms: { field: SA, division: 'chief', field2: GU, charge: 'anvil-impact', tincture: OR } },
    deck: () => foeDeck('cinder', 3, 302, ['k_forgesage', 'k_forgesage', 'k_bolt', 'k_bolt']),
    intro: [
      'The great forge of Hollowpeak is built in the throat of a living volcano. Pactsteel is folded here a thousand times and quenched in the blood of drakes, and the smiths who fold it are deaf to a woman by thirty.',
      '*Brunhild* weighs your shard with her eyes the way she weighs ore. "Undimmed," she says loudly. "A blade with that in the pommel would cut the Gloam itself. Hold still."',
    ],
    outro: ['Brunhild lowers her hammer and, unexpectedly, grins. "Fine. Keep it. But you tell the Margravine I offered. She will want to know I offered."'],
    reward: { gold: 110 },
  },
  {
    id: 'b11', chapter: 'emberwall', x: 760, y: 320, title: 'The Wyrm-Riders',
    foe: { name: 'Varn Drake-Lord', title: 'First of the Wyrm-Riders', faction: 'cinder', hp: 28, level: 'knight', arms: { field: GU, division: 'bendy', field2: '#e06a1a', charge: 'horned-reptile', tincture: SA } },
    deck: () => foeDeck('cinder', 3, 303, ['k_wyrmrider', 'k_wyrmrider', 'k_reaver', 'k_drake']),
    intro: [
      'On the high ledges of the caldera the Embered dragons sleep in the sulphur, and their riders sleep beside them. Something is wrong. The dragons are shivering.',
      '*Varn* is pale with fury and fear. "They are going cold," he says. "Dragons who have burned for three hundred years, going cold. And you walk in with a light that does not dim. Explain that, Bearer. Explain it with your life if you must."',
    ],
    outro: ['As Varn falls back, his drake lifts its great head and looks at your hand. For a moment its eyes burn as bright as they did at the Lanternfall. Then it lays its head at your feet.'],
    reward: { gold: 120, packs: ['cinder'] },
  },
  {
    id: 'b12', chapter: 'emberwall', x: 860, y: 190, title: 'The Caldera Court', boss: true,
    foe: { name: 'Margravine Vaska Cindermantle', title: 'Lady of Hollowpeak', faction: 'cinder', hp: 30, level: 'knight', arms: { field: GU, division: 'plain', field2: GU, charge: 'wyvern', tincture: SA } },
    deck: () => foeDeck('cinder', 3, 304, ['k_vaska', 'k_wyrm', 'k_eruption', 'k_vorthrax']),
    intro: [
      'The court of Hollowpeak sits on the lip of the caldera, so that every petitioner must stand with their back to a lake of fire. *Vaska Cindermantle* likes it that way.',
      '"My grandmother\'s dragon was drowned by the Saltmere witches," she says. "Vaskarith. I bear its name. And now my dragons are going cold, and there is a Bearer in my hall who has seen the Window and the Throne, and I am the last to be told anything. Show me what you are, Bearer. Light belongs to those who can hold it."',
    ],
    outro: [
      'The Margravine laughs, bloodied, and for the first time in your hearing she sounds young. "Then hold it." She tosses you a pactsteel ring from her own hand. "The bay is falling. The Heartshard is rising. Every army in Caeldor is marching south. You had better get there first."',
    ],
    reward: { gold: 170, packs: ['cinder', 'realm'], card: 'k_vaska' },
  },
  // ───────── Chapter IV: the Bay of Glass
  {
    id: 'b13', chapter: 'bay', x: 470, y: 960, title: 'The Salt Market',
    foe: { name: 'Corvin Glasshand', title: 'Prince of Smugglers', faction: 'drowned', hp: 26, level: 'knight', arms: { field: '#1a4a5a', division: 'per-pale', field2: SA, charge: 'hooded-assassin', tincture: ARG } },
    deck: () => foeDeck('drowned', 3, 401, ['d_smuggler', 'd_smuggler', 'd_wraith']),
    intro: [
      'Saltmere stands on ten thousand stilts above the drowned capital, and for the first time in three hundred years the stilts are showing their roots. The bay is falling. The market is in a frenzy.',
      '*Corvin Glasshand* sells shards to anyone, and he has sold to everyone. "An undimmed shard," he purrs. "Do you know what I could get for you? Do you know what I could get for both your hands?"',
    ],
    outro: ['Corvin backs away, all smiles. "No offence meant, no offence taken. You\'ll be wanting the Conclave. They\'ll be wanting you. Everyone always does."'],
    reward: { gold: 110 },
  },
  {
    id: 'b14', chapter: 'bay', x: 360, y: 1060, title: 'The Tidewitch\'s Bargain',
    foe: { name: 'Sister Undine', title: 'of the Brine Conclave', faction: 'drowned', hp: 26, level: 'knight', arms: { field: PU, division: 'barry-wavy', field2: ARG, charge: 'nautilus-shell', tincture: ARG } },
    deck: () => foeDeck('drowned', 3, 402, ['d_coldtide', 'd_coldtide', 'd_siren', 'd_leviathan']),
    intro: [
      'The witches of the *Brine Conclave* meet in a tower that leans out over the water, so that the floor of their council-room is a window onto the drowned city below.',
      '*Sister Undine* holds a shell to her ear. "The dead are frightened," she says. "They have never been frightened before. They say something is coming up from beneath Ysmeret — from beneath the Heartshard itself. They say it has a crown."',
    ],
    outro: ['Undine presses the shell into your hand. Inside it you hear, very faintly, a great choir singing — and under the singing, something else. Something breathing.'],
    reward: { gold: 120 },
  },
  {
    id: 'b15', chapter: 'bay', x: 560, y: 1120, title: 'The Singing Deep',
    foe: { name: 'Cantor Ysmeric', title: 'First Voice of the Drowned Choir', faction: 'drowned', hp: 28, level: 'knight', arms: { field: '#0e3040', division: 'paly', field2: '#16707a', charge: 'drowning', tincture: '#c8fff4' } },
    deck: () => foeDeck('drowned', 3, 403, ['d_cantor', 'd_cantor', 'd_galleon', 'd_callhome', 'd_ysmay']),
    intro: [
      'The bay has fallen far enough that the bell-towers of drowned Ysmeret break the surface like reeds. You wade into the streets of the old capital at low tide, and the dead come out of their houses to watch you pass.',
      '*Cantor Ysmeric* has been singing the Law of Inheritance without pause for three hundred and three years. He stops when he sees you. It is the loudest silence you have ever heard.',
    ],
    outro: ['Ysmeric begins to sing again — a new song, one you have never heard. The dead take it up, street by street. It is a warning. Ahead of you, in the palace of the emperors, something laughs.'],
    reward: { gold: 130, packs: ['drowned'] },
  },
  {
    id: 'b16', chapter: 'bay', x: 470, y: 1240, title: 'The Abbess-Below', boss: true,
    foe: { name: 'Mother Brine', title: 'Abbess-Below, Eldest of the Conclave', faction: 'drowned', hp: 30, level: 'knight', arms: { field: '#0a2a40', division: 'barry-wavy', field2: '#3a8a90', charge: 'tarot-02-the-high-priestess', tincture: ARG } },
    deck: () => foeDeck('drowned', 3, 404, ['d_brine', 'd_ysmay', 'd_bayrises', 'd_dragbeneath', 'd_leviathan']),
    intro: [
      '*Mother Brine* waits on the steps of the drowned palace with the tide around her ankles. She has traded so much of herself to the dead that she is more water than woman.',
      '"I know what is in the palace," she says. "I have always known. I sang it to sleep three hundred years ago, and I have sung it to sleep every night since. My voice is failing, child. Give me your light and I will sing for another thousand years. Refuse — and you will have to face him yourself."',
    ],
    outro: [
      'Mother Brine sinks to the steps. "So be it," she whispers. "He was the last Warden of the Lantern. He reached for its heart to make himself a god, and he broke it — and the dark it held back made him a king instead."',
      '"*Aurex*. The Lampless King. He is awake."',
    ],
    reward: { gold: 180, packs: ['drowned', 'realm'], card: 'd_brine' },
  },
  // ───────── Finale
  {
    id: 'b17', chapter: 'finale', x: 470, y: 1100, title: 'The Lampless King', boss: true, final: true,
    foe: { name: 'Aurex IX, the Lampless King', title: 'Last Warden of the Lantern', faction: 'gloam', sigil: 'gloam', hp: 30, level: 'lord', arms: { field: SA, division: 'plain', field2: SA, charge: 'overlord-helm', tincture: '#a8a8c8' } },
    deck: () => gloamDeck(999, ['g_aurex', 'g_wyrm', 'g_grasp', 'g_longdusk', 'g_knight', 'g_shade', 'n_witch', 'n_slayer']),
    intro: [
      'The Heartshard has risen from the Bay of Glass on a pillar of black water, and it is dark. Not dim: *dark*, a hole in the sky the shape of a star. On the steps beneath it sits the last Emperor of Ysmeret.',
      '*Aurex IX* wears the crown he wore on the night of the Lanternfall, and the Gloam pours off him like smoke from a snuffed wick. "Three hundred years I have drunk the light from below," he says, in a voice like a closing door. "From the windows, the trees, the dragons, the dead. One shard remains that I cannot reach. Bring it to me, Bearer. Let us finish what I began."',
      'Behind you, on the shore, the banners of all four powers have come to watch.',
    ],
    outro: [
      'The Lampless King breaks like a pane of black glass, and from every shard of him, light pours out — three hundred years of stolen light, returning.',
      'Your shard leaps from your palm into the Heartshard, and the Heartshard *burns*. Across Caeldor, the Great Window blazes blue and gold. The Lanterntrees bloom out of season. The dragons of the Emberwall roar fire into the sky. And beneath the bay, the Drowned Choir sings a song it has not sung in three hundred years: the hymn of morning.',
      'The Lantern is not relit. Not yet. But for the first time since the Lanternfall, it is *dawn*.',
    ],
    reward: { gold: 300, packs: ['realm', 'realm', 'realm'], card: 'g_aurex' },
  },
];

export const battleById = (id) => BATTLES.find((b) => b.id === id);
export const nextBattle = (done) => BATTLES.find((b) => !done.includes(b.id));
