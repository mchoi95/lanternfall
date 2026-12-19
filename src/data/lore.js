// The Codex of Caeldor — in-game lore. Paragraph strings; *word* = rubric (red ink).
export const CODEX = [
  {
    id: 'world', title: 'The Realm of Caeldor', sub: 'Being a True Account of the World', faction: 'neutral', icon: 'castle',
    body: [
      'Caeldor is a long, broken country between two seas. In the west lie the gentle plains of *Aurel*, where bells ring from a hundred spires. In the heart of the land lies the *Wyrdwood*, a forest so old that its oaks remember the first emperors. In the north rises the *Emberwall*, a chain of mountains that burns. And in the south, where the land ends, lies the *Bay of Glass*, whose waters close over the drowned capital of an empire.',
      'For twelve hundred years the sky above Caeldor held two lights. One was the Sun. The other was the *Lantern*: a pale, unsetting second moon that hung low over the Bay of Glass. Its light was called *lumen*, and lumen was the source of every miracle. Under the Lantern a village priest could mend a broken leg with a prayer, and a soldier who knew the words could turn an arrow with his hand.',
      'The Lantern is gone now. What remains of it lies scattered across Caeldor in burning pieces called *shards*. Magic works only near a shard. Every throne, every army, and every faith in the realm is built upon the shards it holds — and every one of them is dimming.',
    ],
  },
  {
    id: 'lanternfall', title: 'The Lanternfall', sub: 'Year Nought of the Reckoning', faction: 'gloam', icon: 'falling-star',
    body: [
      'In the forty-first year of *Aurex IX*, last Emperor of Ysmeret and Warden of the Lantern, a sound was heard across the whole of Caeldor, as of a great bell struck once. Every man, woman and beast heard it in the same instant, from the Emberwall to the sea. Then the Lantern cracked.',
      'It fell over forty nights, in burning pieces. Shards struck the plains of Aurel and set the wheat on fire. Shards fell among the oaks of the Wyrdwood. Shards plunged into the calderas of the Emberwall, where the dragons slept. And the greatest piece of all — the *Heartshard*, the burning core — fell into the Bay of Glass. The sea rose up like a wall, and the imperial city of *Ysmeret*, Pearl of the World, was gone by morning.',
      'Then came the *Long Dusk*: eighty years of grey skies, failed harvests and plague. The Empire did not fall so much as come apart in the hand, like wet paper. Out of its pieces grew four new powers, each of which believes it knows what the Lantern was, why it fell, and what must be done with what remains.',
      'Scholars now date all things from that night. The present year is *303 A.L.* — After Lanternfall.',
    ],
  },
  {
    id: 'concord', title: 'The Aurelian Concord', sub: 'Lux Redeunda — The Light Shall Return', faction: 'concord', icon: 'heraldic-sun',
    body: [
      '*Who they are.* A union of bishop-princes ruling the bell-towered plains of Aurel from the cathedral-city of *Solenne*. Their sovereign is the *Hierarch*, presently Celestine IV, who sits upon the Gilded Throne. Their sword is the *Order of the Gilded Sun*, knights sworn to poverty, chastity and absolute obedience.',
      '*What they believe.* The Concord teaches that the Lantern was the eye of the *Lamplighter*, the god who made the world, and that it fell because mankind grew proud. It will be relit only when every shard has been gathered under one roof and one faith. To this end they are building the *Great Window* of Solenne: one hundred and forty panes, each set with a shard, each guarded by a knight.',
      '*Their magic.* In the eleventh year of the Long Dusk, *Saint Ondine of the Glass* discovered that powdered shard, fired into coloured glass, would hold lumen the way a cistern holds rain. Every Concord church is now a fortress of *Lumen Windows*, and every Concord miracle is a *Litany*, sung before the glass. Their power is shielding, mending, and the slow, terrible patience of a wall.',
      '*Why they fight.* The Concord regards every shard not in a Concord window as stolen from God. In *141 A.L.*, Hierarch Benedek II declared the glowing Lanterntrees of the Wyrdwood to be idols and sent the Gilded Sun to fell them: the *Thornfire Crusade*. A third of the forest burned. The Courts have never forgiven it, and the Concord has never apologised.',
    ],
  },
  {
    id: 'thornwood', title: 'The Thornwood Covenant', sub: 'What Falls, Takes Root', faction: 'thornwood', icon: 'stag-head',
    body: [
      '*Who they are.* The *Antlered Courts* of the Wyrdwood: forest clans, druids, and the beasts sworn to them, ruled by *Maelis the Antler Queen*, who is called the Voice of Hethra. The Courts were never conquered by the Empire. They held their lands by treaty — the *Green Accord* — and the Empire, wisely, kept it.',
      '*What they believe.* The Courts worship *Hethra, the Horned Mother*, and they teach that the Lantern did not break. *It was sown.* Where shards fell among the roots, trees grew whose heartwood glows by night: the *Lanterntrees*. In a thousand years, the Courts say, those trees will flower, and the Lantern will rise again out of the earth. To dig up a shard is to murder a god\'s child.',
      '*Their magic.* The Green is slow, and it does not forget. Druids sing seeds into saplings and saplings into walls. Beasts of the Wyrdwood grow strong under their touch. Thornwood armies begin small and grow, season by season, into something that cannot be stopped.',
      '*Why they fight.* After the Thornfire the Courts swore the *Thorn Oath*: no Concord steel beneath their boughs, ever again. The forest raised the *Briarwall*, a living rampart of thorn forty miles long. They despise the Margraves, whose dragons were hired to burn it, and they regard the *Drowned* as an abomination — dead who were never returned to the soil.',
    ],
  },
  {
    id: 'cinder', title: 'The Cinder Margraves', sub: 'Light Belongs to Those Who Can Hold It', faction: 'cinder', icon: 'wyvern',
    body: [
      '*Who they are.* The war-lords of the *Emberwall*, the burning mountains of the north. Under the Empire they were the *Margraves of the Dragon Legions*, frontier lords who held the passes against the wild drakes. When the Empire drowned, no one came to relieve them. So they stayed, and they made the mountains theirs. They are ruled from the caldera-fortress of *Hollowpeak* by *Margravine Vaska Cindermantle*.',
      '*What they believe.* Nothing, say their enemies. The Margraves would answer that they believe what they can see: that the Lantern is broken, that no god is coming to mend it, and that light belongs to those strong enough to hold it.',
      '*Their magic.* Shards that fell into the volcanoes were swallowed by the dragons, who became the *Embered*: vast, burning and terribly clever. The Margraves bind them with *Cinder Pacts*, oaths sealed in blood that tie a dragon to a bloodline for as long as both shall live. They forge shard-slag into *pactsteel*, quenched in drake-blood. Their power is fire: fast, ruinous, and paid for in their own blood.',
      '*Why they fight.* In *188 A.L.* the Concord paid the Margraves to burn the Briarwall. The Margraves took the gold — and then took the Concord cathedral of *Saint-Calix* as well. In *251 A.L.* the tidewitches of Saltmere drowned the great dragon *Vaskarith* in the Bay of Glass. The Cindermantles have sworn a blood-feud against Saltmere that will end only when the bay boils.',
    ],
  },
  {
    id: 'drowned', title: 'The Drowned Choir', sub: 'Nothing Is Lost That the Sea Remembers', faction: 'drowned', icon: 'sea-serpent',
    body: [
      '*Who they are.* When the Heartshard struck the Bay of Glass, the people of Ysmeret did not die. Its light, trapped beneath the water, holds them still. The *Drowned* walk the sunken streets of the old capital, and the imperial *Choral Colleges* — who kept the laws of the Empire not in ink but in song — are singing yet. Above the wreck, on salt-crusted islets and towers on stilts, the descendants of the survivors built *Saltmere*: a merchant republic ruled by the *Brine Conclave* of tidewitches.',
      '*What they believe.* That the Empire never ended. It merely went under. Saltmere considers itself the true capital of Caeldor, the Drowned its truest citizens, and every shard in the realm a piece of imperial property on loan. Their eldest witch, *Mother Brine, Abbess-Below*, has sung with the dead so long she can no longer remember being alive.',
      '*Their magic.* *Tidesong* is the art of bargaining with the dead. The Drowned trade shards and secrets for memories, and memory is a kind of power: it can freeze a foe in place, call back the fallen, or pull an enemy beneath the waves. Their power is control: patience, cold, and the certainty that everything comes back with the tide.',
      '*Why they fight.* Saltmere sold shards to every side of every war, and made enemies of all of them. Now the Heartshard is rising — the waters of the bay are falling for the first time in three centuries — and every power in Caeldor is marching south to claim it.',
    ],
  },
  {
    id: 'gloam', title: 'The Gloam', sub: 'That Which the Lantern Held Back', faction: 'gloam', icon: 'evil-moon',
    body: [
      'In the year *302 A.L.* the shards began to dim. Lumen Windows went grey at noon. Lanterntrees shed their leaves in spring. Embered dragons grew cold, and mad. Beneath the bay, the Choir faltered in its song.',
      'Something is drinking the light. The common folk call it the *Gloam*: a living dusk that seeps up from cellars and wells and the places where shadows lie too long. Where the Gloam passes, candles gutter, dogs refuse to bark, and the dead do not stay down. At the village of *Vell* it took every soul in a single night, and the bell-ringer rang until his rope burned through.',
      'The Concord calls it judgement. The Courts call it winter. The Margraves call it an enemy, and sharpen their steel. Only the Drowned, who remember the night of the Lanternfall, are afraid. They whisper that the Lantern was never a god\'s eye, nor a seed, nor a prize — that it was a *lid*. And that someone, three hundred years ago, tried to open it.',
    ],
  },
  {
    id: 'bearer', title: 'The Lanternbearers', sub: 'Of Those Who Carry Light', faction: 'neutral', icon: 'lantern',
    body: [
      'Perhaps one soul in ten thousand can carry a shard against their skin without its light fading. They are called *Lanternbearers*, and every power in Caeldor would kill to own one. Shards carried by a Bearer do not dim. Some say they grow brighter.',
      'You are such a one. On the night the shards first flickered, you were found on the road outside Vell with a sliver of the Lantern burning in your palm. It has not dimmed since. Lately it has begun to pull — south, always south, toward the Bay of Glass and the Heartshard rising from it.',
      'Choose a banner. Walk the realm. Every power in Caeldor will try to claim you. Before the end you will have to decide whether the Lantern should be relit — and by whom.',
    ],
  },
  {
    id: 'timeline', title: 'A Reckoning of Years', sub: 'From the Chronicle of the Choral Colleges', faction: 'neutral', icon: 'scroll-unfurled',
    timeline: [
      ['c. 1200 B.L.', 'The Lantern first recorded in the sky. Foundation of Ysmeret.'],
      ['412 B.L.', 'The Green Accord between the Empire and the Antlered Courts.'],
      ['90 B.L.', 'The Emberwall raised; the Dragon Legions garrison the north.'],
      ['0', 'The Lanternfall. Ysmeret drowns. The Long Dusk begins.'],
      ['11 A.L.', 'Saint Ondine fires the first Lumen Window.'],
      ['34 A.L.', 'The Margraves seal the first Cinder Pact, at Hollowpeak.'],
      ['61 A.L.', 'Death of Saint Ondine. The Aurelian Concord proclaimed.'],
      ['80 A.L.', 'End of the Long Dusk. Saltmere founded on the stilts above Ysmeret.'],
      ['141 A.L.', 'The Thornfire Crusade. A third of the Wyrdwood burns.'],
      ['143 A.L.', 'The Thorn Oath sworn. The Briarwall rises.'],
      ['188 A.L.', 'The Pact of Ash betrayed. Saint-Calix falls to the Margraves.'],
      ['219 A.L.', 'The Salt Embargo. The bay freezes in midsummer.'],
      ['251 A.L.', 'The dragon Vaskarith drowned by the Brine Conclave.'],
      ['302 A.L.', 'The Second Dimming begins. The Gloam is first seen.'],
      ['303 A.L.', 'Vell is lost. The waters of the bay begin to fall. The present day.'],
    ],
  },
];
