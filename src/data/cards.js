// LANTERNFALL — the card set.
// Rules text uses {Keyword} markup; the UI renders those in rubricated small caps.
// Effect specs ({do, to, ...}) are executed by engine/game.js.

export const FACTIONS = ['concord', 'thornwood', 'cinder', 'drowned', 'neutral'];
export const RARITIES = ['common', 'uncommon', 'rare', 'legendary'];

const DB = {};
function U(id, name, faction, rarity, cost, atk, hp, o = {}) {
  DB[id] = { id, name, faction, rarity, cost, atk, hp, type: 'unit', kw: o.kw || [], sub: o.sub || '', text: o.text || '', flavor: o.flavor || '', art: o.art || {}, collectible: o.collectible !== false, ...pick(o) };
}
function R(id, name, faction, rarity, cost, o = {}) {
  DB[id] = { id, name, faction, rarity, cost, type: 'rite', kw: [], sub: o.sub || 'Rite', text: o.text || '', flavor: o.flavor || '', art: o.art || {}, collectible: o.collectible !== false, target: o.target || null, filter: o.filter || null, fx: o.fx || [] };
}
function pick(o) {
  const r = {};
  for (const k of ['herald', 'requiem', 'vigil', 'dusk', 'onRite', 'onAllyDeath', 'aura']) if (o[k]) r[k] = o[k];
  return r;
}
const T = { collectible: false };

/* ═════════════════════════ THE AURELIAN CONCORD ═════════════════════════ */
U('c_novice', 'Novice of the Window', 'concord', 'common', 1, 1, 2, {
  sub: 'Cleric', text: '{Herald}: Restore 3 Health to your Liege.',
  herald: { fx: [{ do: 'heal', to: 'myLiege', n: 3 }] },
  flavor: 'Every pane is a prayer, and every prayer must be polished before dawn.',
  art: { icon: 'monk-face', ground: 'none', halo: 1 } });
U('c_acolyte', 'Lantern Acolyte', 'concord', 'common', 1, 1, 1, {
  kw: ['ward'], sub: 'Cleric', text: '{Ward}',
  flavor: 'She carries a lamp no wind can touch, and a faith no doubt can reach.',
  art: { icon: 'robe', halo: 1 } });
U('c_shieldbearer', 'Shieldbearer of Solenne', 'concord', 'common', 2, 1, 4, {
  kw: ['bulwark'], sub: 'Soldier', text: '{Bulwark}',
  flavor: '"The walls of Solenne are stone. Its gates are men."',
  art: { icon: 'templar-shield' } });
U('c_squire', 'Gilded Squire', 'concord', 'common', 2, 2, 3, {
  sub: 'Knight', text: '{Herald}: Give another friendly unit +1/+1.',
  herald: { target: 'otherFriendlyUnit', fx: [{ do: 'buff', to: 'target', atk: 1, hp: 1 }] },
  flavor: 'He polishes his master\'s mail by candlelight and dreams of his own spurs.',
  art: { icon: 'swordman', ground: 'hills' } });
U('c_martyr', 'Bell-Ringer Martyr', 'concord', 'common', 2, 2, 1, {
  sub: 'Cleric', text: '{Requiem}: Restore 4 Health to your Liege.',
  requiem: [{ do: 'heal', to: 'myLiege', n: 4 }],
  flavor: 'When the Gloam came to Vell, Brother Aldo rang the bell until the rope burned through his hands.',
  art: { icon: 'ringing-bell', halo: 1 } });
U('c_penitent_knight', 'Knight-Penitent', 'concord', 'common', 3, 3, 3, {
  kw: ['ward'], sub: 'Knight', text: '{Ward}',
  flavor: 'Their visors are welded shut. They will see the sky again when the Lantern is relit.',
  art: { icon: 'black-knight-helm' } });
U('c_glasswright', 'Glasswright of Solenne', 'concord', 'common', 3, 2, 3, {
  sub: 'Artisan', text: '{Herald}: Give a friendly unit {Ward}.',
  herald: { target: 'friendlyUnit', fx: [{ do: 'buff', to: 'target', kw: ['ward'] }] },
  flavor: 'Ground shard, cobalt, and the ash of saints: the recipe for a Lumen Window is older than the Concord itself.',
  art: { icon: 'beams-aura' } });
U('c_choir', 'Choir of Saint Ondine', 'concord', 'uncommon', 3, 3, 4, {
  sub: 'Cleric', text: '{Vigil}: Restore 2 Health to all friendly characters.',
  vigil: [{ do: 'heal', to: 'allFriendly', n: 2 }],
  flavor: 'They sing the Litany of Glass in four parts, and the windows answer in a fifth.',
  art: { icon: 'prayer', halo: 1 } });
U('c_bannerknight', 'Banner-Knight of Aurel', 'concord', 'uncommon', 4, 3, 4, {
  sub: 'Knight', text: 'Your other units have +1 Attack.',
  aura: { atk: 1 },
  flavor: 'Azure, a sun in splendour Or. Men have died for that banner. Men have killed for it more often.',
  art: { icon: 'knight-banner', ground: 'hills' } });
U('c_templar', 'Templar of the Dawn', 'concord', 'common', 4, 4, 5, {
  kw: ['bulwark'], sub: 'Knight', text: '{Bulwark}',
  flavor: 'The Order of the Gilded Sun keeps no treasury. It keeps only vows, and it keeps them absolutely.',
  art: { icon: 'cross-shield' } });
U('c_inquisitor', 'Inquisitor of Glass', 'concord', 'uncommon', 4, 3, 4, {
  sub: 'Cleric', text: '{Herald}: Destroy an enemy unit with 3 or less Attack.',
  herald: { target: 'enemyUnit', filter: { maxAtk: 3 }, fx: [{ do: 'destroy', to: 'target' }] },
  flavor: '"Hold the heretic to the window. If the light passes through him, he may live."',
  art: { icon: 'executioner-hood' } });
U('c_griffin', 'Griffin of the Sun-Spire', 'concord', 'rare', 5, 4, 3, {
  kw: ['swift', 'ward'], sub: 'Beast', text: '{Swift}. {Ward}',
  flavor: 'Bred in the bell-towers of Solenne, they will not land on any roof without a cross.',
  art: { icon: 'griffin-symbol', halo: 1 } });
U('c_warden', 'Warden of the Great Window', 'concord', 'uncommon', 6, 5, 6, {
  kw: ['bulwark'], sub: 'Knight', text: '{Bulwark}. {Herald}: Restore 3 Health to your Liege.',
  herald: { fx: [{ do: 'heal', to: 'myLiege', n: 3 }] },
  flavor: 'One hundred and forty panes, each holding a shard. One warden for every pane.',
  art: { icon: 'visored-helm' } });
U('c_seraph', 'Seraph of the Rose Window', 'concord', 'rare', 7, 6, 6, {
  kw: ['ward', 'drain'], sub: 'Angel', text: '{Ward}. {Drain}',
  flavor: 'It stepped out of the glass at Saint-Calix the night the dragons came, and the glass has been empty ever since.',
  art: { icon: 'angel-outfit', halo: 1 } });
U('c_ondine', 'Saint Ondine of the Glass', 'concord', 'legendary', 6, 4, 6, {
  sub: 'Saint', text: '{Vigil}: Give all other friendly units {Ward}.',
  vigil: [{ do: 'buff', to: 'otherFriendlyUnits', kw: ['ward'] }],
  flavor: 'In the eleventh year of the Long Dusk she ground the first shard into cobalt, and the first window burned like morning.',
  art: { icon: 'aura', halo: 2 } });
U('c_hierarch', 'Hierarch Celestine IV', 'concord', 'legendary', 8, 6, 8, {
  sub: 'Sovereign', text: '{Herald}: Restore 6 Health to your Liege. Give all other friendly units +1/+1.',
  herald: { fx: [{ do: 'heal', to: 'myLiege', n: 6 }, { do: 'buff', to: 'otherFriendlyUnits', atk: 1, hp: 1 }] },
  flavor: 'Sixty-first heir to the Gilded Throne, she has never once seen the Lantern, and has never once doubted it.',
  art: { icon: 'throne-king', halo: 2 } });
R('c_sunblessing', 'Sunblessing', 'concord', 'common', 1, {
  text: 'Give a friendly unit +1/+2.', target: 'friendlyUnit', fx: [{ do: 'buff', to: 'target', atk: 1, hp: 2 }],
  flavor: 'Aurelian infants are held up to the east window at their naming. Some say it shows.',
  art: { icon: 'heraldic-sun' } });
R('c_lumenward', 'Lumen Ward', 'concord', 'common', 1, {
  text: 'Give a friendly unit {Ward}. Draw a card.', target: 'friendlyUnit', fx: [{ do: 'buff', to: 'target', kw: ['ward'] }, { do: 'draw', n: 1 }],
  flavor: 'A single candle, rightly blessed, will turn a blade.',
  art: { icon: 'candle-light' } });
R('c_judgement', 'Judgement of Glass', 'concord', 'common', 2, {
  text: 'Deal 3 damage to an enemy unit.', target: 'enemyUnit', fx: [{ do: 'damage', to: 'target', n: 3 }],
  flavor: 'The window does not forgive. The window only shines.',
  art: { icon: 'sun-spear' } });
R('c_mending', 'Rite of Mending', 'concord', 'uncommon', 2, {
  text: 'Restore 5 Health to a character. Draw a card.', target: 'friendly', fx: [{ do: 'heal', to: 'target', n: 5 }, { do: 'draw', n: 1 }],
  flavor: 'Water from the font, light from the glass, and a name spoken thrice.',
  art: { icon: 'holy-grail' } });
R('c_hymn', 'Hymn of the Host', 'concord', 'uncommon', 3, {
  text: 'Give all friendly units +1/+1.', fx: [{ do: 'buff', to: 'allFriendlyUnits', atk: 1, hp: 1 }],
  flavor: '"Sing, and be one voice. Stand, and be one wall."',
  art: { icon: 'angel-wings' } });
R('c_dawnfire', 'Dawnfire Hymn', 'concord', 'rare', 6, {
  text: 'Deal 3 damage to all enemy units. Restore 3 Health to your Liege.', fx: [{ do: 'damage', to: 'allEnemyUnits', n: 3 }, { do: 'heal', to: 'myLiege', n: 3 }],
  flavor: 'The east windows of Solenne are angled so that, once a year, the dawn burns the nave clean.',
  art: { icon: 'sun-radiations' } });
R('c_finaljudgement', 'Final Judgement', 'concord', 'rare', 7, {
  text: 'Destroy all units.', fx: [{ do: 'destroy', to: 'allUnits' }],
  flavor: 'The Concord teaches that when the Lantern is relit, it will look upon every soul at once.',
  art: { icon: 'all-seeing-eye' } });
U('tok_penitent', 'Penitent', 'concord', 'common', 1, 1, 1, { ...T, sub: 'Cleric', flavor: 'Barefoot, ash-browed, unafraid.', art: { icon: 'kneeling' } });

/* ═════════════════════════ THE THORNWOOD COVENANT ═════════════════════════ */
U('t_seedling', 'Seedling of Hethra', 'thornwood', 'common', 1, 0, 1, {
  kw: ['bloom'], sub: 'Plant', text: '{Bloom}',
  flavor: 'Where a shard fell among the roots, a tree grew that glowed at night. Where that tree drops seed, the forest remembers.',
  art: { icon: 'seedling', ground: 'hills' } });
U('t_sprite', 'Bramble Sprite', 'thornwood', 'common', 1, 2, 1, {
  sub: 'Fae', text: '',
  flavor: 'Small, quick, and extremely interested in your eyes.',
  art: { icon: 'fairy' } });
U('t_adder', 'Nightshade Adder', 'thornwood', 'common', 2, 1, 2, {
  kw: ['venom'], sub: 'Beast', text: '{Venom}',
  flavor: 'The Courts do not poison their arrows. They do not need to.',
  art: { icon: 'snake', ground: 'hills' } });
U('t_wolf', 'Wyrdwood Wolf', 'thornwood', 'common', 2, 3, 2, {
  sub: 'Beast', text: '',
  flavor: 'Every pack in the Wyrdwood is oath-sworn to a Court. Every Court is oath-sworn to the pack.',
  art: { icon: 'wolf-howl' } });
U('t_owl', 'Hollow-Eyed Owl', 'thornwood', 'common', 2, 1, 1, {
  sub: 'Beast', text: '{Herald}: Draw a card.',
  herald: { fx: [{ do: 'draw', n: 1 }] },
  flavor: 'It watched the Thornfire Crusade from a branch that did not burn, and it has told the Queen everything.',
  art: { icon: 'barn-owl' } });
U('t_rootcaller', 'Rootcaller', 'thornwood', 'uncommon', 2, 2, 2, {
  sub: 'Druid', text: '{Herald}: Gain an empty Candle.',
  herald: { fx: [{ do: 'ramp', n: 1 }] },
  flavor: 'She sings to the roots in the old tongue, and the roots, very slowly, sing back.',
  art: { icon: 'tree-roots', ground: 'hills' } });
U('t_boar', 'Mossback Boar', 'thornwood', 'common', 3, 2, 4, {
  kw: ['bulwark'], sub: 'Beast', text: '{Bulwark}',
  flavor: 'Moss grows on its back. Concord knights grow under its hooves.',
  art: { icon: 'boar', ground: 'hills' } });
U('t_lasher', 'Thornlasher', 'thornwood', 'common', 3, 2, 2, {
  sub: 'Druid', text: '{Herald}: Deal 2 damage.',
  herald: { target: 'any', fx: [{ do: 'damage', to: 'target', n: 2 }] },
  flavor: 'The Briarwall has many gates. All of them bite.',
  art: { icon: 'vine-whip' } });
U('t_huntress', 'Huntress of the Antlered Court', 'thornwood', 'uncommon', 3, 2, 3, {
  sub: 'Ranger', text: '{Herald}: Summon a 2/1 Wolfling with {Swift}.',
  herald: { fx: [{ do: 'summon', card: 'tok_wolfling', n: 1 }] },
  flavor: '"Run, little sister. The Gilded Sun is in our woods again."',
  art: { icon: 'archer', ground: 'hills' } });
U('t_lanterntree', 'Lanterntree Sapling', 'thornwood', 'rare', 3, 1, 5, {
  sub: 'Plant', text: '{Vigil}: Gain a Candle this turn.',
  vigil: [{ do: 'candle', n: 1 }],
  flavor: 'Its heartwood glows with stolen starlight. The Concord would burn the whole forest to get at it. Once, they tried.',
  art: { icon: 'holy-oak', ground: 'hills', halo: 1 } });
U('t_bear', 'Barrowbear', 'thornwood', 'common', 4, 5, 3, {
  sub: 'Beast', text: '',
  flavor: 'They sleep in the old burial mounds, and wake hungry for the living.',
  art: { icon: 'bear-head' } });
U('t_ancient', 'Briarwall Ancient', 'thornwood', 'common', 5, 4, 6, {
  kw: ['bulwark'], sub: 'Treant', text: '{Bulwark}',
  flavor: 'After the Thornfire, the trees swore the Thorn Oath with the Courts. They have kept it better than any man.',
  art: { icon: 'evil-tree', ground: 'hills' } });
U('t_stag', 'Great Stag of Wyrdwood', 'thornwood', 'rare', 5, 5, 5, {
  sub: 'Beast', text: '{Herald}: Give all other friendly units +1/+1.',
  herald: { fx: [{ do: 'buff', to: 'otherFriendlyUnits', atk: 1, hp: 1 }] },
  flavor: 'To see it is a blessing. To follow it is a war.',
  art: { icon: 'deer', ground: 'hills', halo: 1 } });
U('t_colossus', 'Eldertree Colossus', 'thornwood', 'uncommon', 7, 6, 8, {
  kw: ['bulwark'], sub: 'Treant', text: '{Bulwark}',
  flavor: 'It was a sapling when the Empire was young. It intends to be a sapling when the Empire is forgotten.',
  art: { icon: 'oak', ground: 'hills' } });
U('t_maelis', 'Maelis, the Antler Queen', 'thornwood', 'legendary', 6, 5, 6, {
  sub: 'Sovereign', text: '{Dusk}: Give all other friendly units +1/+1.',
  dusk: [{ do: 'buff', to: 'otherFriendlyUnits', atk: 1, hp: 1 }],
  flavor: 'Voice of Hethra, Keeper of the Thorn Oath. She was crowned with the antlers of the stag that died to carry her out of the Thornfire.',
  art: { icon: 'woman-elf-face', halo: 2 } });
U('t_hethra', 'Hethra, the Horned Mother', 'thornwood', 'legendary', 9, 9, 9, {
  kw: ['bulwark'], sub: 'Goddess', text: '{Bulwark}. {Herald}: Give all other friendly units +2/+2.',
  herald: { fx: [{ do: 'buff', to: 'otherFriendlyUnits', atk: 2, hp: 2 }] },
  flavor: '"The Lantern did not break, child. It was sown."',
  art: { icon: 'tree-face', halo: 2, ground: 'hills' } });
R('t_briars', 'Entangling Briars', 'thornwood', 'common', 1, {
  text: 'Deal 1 damage to an enemy unit and {Fetter} it.', target: 'enemyUnit', fx: [{ do: 'damage', to: 'target', n: 1 }, { do: 'fetter', to: 'target' }],
  flavor: 'The forest has no gaolers. It has no need of them.',
  art: { icon: 'thorny-vine' } });
R('t_rootbranch', 'Root and Branch', 'thornwood', 'common', 2, {
  text: 'Gain an empty Candle. Draw a card.', fx: [{ do: 'ramp', n: 1 }, { do: 'draw', n: 1 }],
  flavor: 'An acorn is an oath the oak makes to the future.',
  art: { icon: 'acorn' } });
R('t_heartwood', 'Heartwood Blessing', 'thornwood', 'common', 2, {
  text: 'Give a friendly unit +2/+3.', target: 'friendlyUnit', fx: [{ do: 'buff', to: 'target', atk: 2, hp: 3 }],
  flavor: 'Bark for skin, sap for blood, and a slow green patience.',
  art: { icon: 'oak-leaf' } });
R('t_arrow', 'Thorned Arrow', 'thornwood', 'common', 3, {
  text: 'Deal 4 damage to a unit.', target: 'anyUnit', fx: [{ do: 'damage', to: 'target', n: 4 }],
  flavor: 'Fletched with owl feather, tipped with blackthorn, aimed with a grudge 160 years old.',
  art: { icon: 'thorned-arrow' } });
R('t_wildhunt', 'The Wild Hunt', 'thornwood', 'uncommon', 4, {
  text: 'Summon three 2/1 Wolflings with {Swift}.', fx: [{ do: 'summon', card: 'tok_wolfling', n: 3 }],
  flavor: 'On the longest night the horn is blown, and every hound in the Wyrdwood remembers what it is.',
  art: { icon: 'hunting-horn' } });
R('t_returnroot', 'Return to the Root', 'thornwood', 'uncommon', 5, {
  text: 'Destroy an enemy unit. Summon a 2/2 Thornling.', target: 'enemyUnit', fx: [{ do: 'destroy', to: 'target' }, { do: 'summon', card: 'tok_thornling', n: 1 }],
  flavor: 'All flesh is grass. The Courts merely hasten the harvest.',
  art: { icon: 'grave-flowers' } });
R('t_seasons', 'The Turning of Seasons', 'thornwood', 'rare', 6, {
  text: 'Give all friendly units +2/+2 and {Bulwark}.', fx: [{ do: 'buff', to: 'allFriendlyUnits', atk: 2, hp: 2, kw: ['bulwark'] }],
  flavor: 'Spring is a promise. Autumn is a threat.',
  art: { icon: 'leaf-swirl' } });
U('tok_wolfling', 'Wolfling', 'thornwood', 'common', 1, 2, 1, { ...T, kw: ['swift'], sub: 'Beast', text: '{Swift}', flavor: 'All teeth and enthusiasm.', art: { icon: 'wolf-head' } });
U('tok_thornling', 'Thornling', 'thornwood', 'common', 2, 2, 2, { ...T, sub: 'Plant', flavor: 'It grew from the grave in a single night.', art: { icon: 'vine-flower' } });

/* ═════════════════════════ THE CINDER MARGRAVES ═════════════════════════ */
U('k_whelp', 'Ember Whelp', 'cinder', 'common', 1, 2, 1, {
  sub: 'Dragon', text: '{Requiem}: Deal 1 damage to the enemy Liege.',
  requiem: [{ do: 'damage', to: 'enemyLiege', n: 1 }],
  flavor: 'Hatched in the caldera, fed on shard-slag. It bites like a forge and dies like a firework.',
  art: { icon: 'imp' } });
U('k_acolyte', 'Pyre Acolyte', 'cinder', 'common', 2, 2, 3, {
  sub: 'Cultist', text: '{Herald}: Deal 1 damage.',
  herald: { target: 'any', fx: [{ do: 'damage', to: 'target', n: 1 }] },
  flavor: 'The pyre-priests of Hollowpeak teach that fire is the only honest god: it takes, and it is warm.',
  art: { icon: 'cultist' } });
U('k_sellsword', 'Pactsteel Sellsword', 'cinder', 'common', 2, 3, 2, {
  sub: 'Warrior', text: '',
  flavor: 'Pactsteel is quenched in dragon blood. Pactsteel sellswords are paid in it.',
  art: { icon: 'battle-axe' } });
U('k_duelist', 'Bloodbound Duelist', 'cinder', 'common', 3, 3, 3, {
  sub: 'Warrior', text: '{Herald}: Your Liege takes 3 damage. Gain +2/+2.',
  herald: { fx: [{ do: 'damage', to: 'myLiege', n: 3 }, { do: 'buff', to: 'self', atk: 2, hp: 2 }] },
  flavor: 'A Cinder Pact is signed in blood. A Cinder duel is concluded in it.',
  art: { icon: 'horned-helm' } });
U('k_berserker', 'Ash-Clan Berserker', 'cinder', 'common', 3, 3, 3, {
  kw: ['fury'], sub: 'Warrior', text: '{Fury}',
  flavor: 'They rub volcanic ash into their eyes before battle, so that the last thing they see is grey.',
  art: { icon: 'crossed-axes' } });
U('k_forgesage', 'Forge-Sage of Hollowpeak', 'cinder', 'rare', 3, 3, 4, {
  sub: 'Smith', text: 'Whenever you cast a Rite, deal 1 damage to a random enemy.',
  onRite: [{ do: 'damage', to: 'randomEnemy', n: 1 }],
  flavor: 'Every blow of her hammer is a word. Every blade she finishes is a sentence. Some are death sentences.',
  art: { icon: 'anvil-impact' } });
U('k_sentinel', 'Emberwall Sentinel', 'cinder', 'common', 4, 3, 6, {
  kw: ['bulwark'], sub: 'Warrior', text: '{Bulwark}',
  flavor: 'The Empire built the Emberwall to keep the dragons out. The Margraves stayed on to keep the Empire out.',
  art: { icon: 'heavy-helm' } });
U('k_golem', 'Furnace Golem', 'cinder', 'common', 4, 4, 4, {
  sub: 'Construct', text: '{Requiem}: Deal 3 damage to a random enemy unit.',
  requiem: [{ do: 'damage', to: 'randomEnemyUnit', n: 3 }],
  flavor: 'When it breaks, the furnace inside does not.',
  art: { icon: 'metal-golem-head' } });
U('k_wyrmrider', 'Wyrm-Rider', 'cinder', 'uncommon', 4, 5, 3, {
  kw: ['swift'], sub: 'Knight', text: '{Swift}',
  flavor: 'Rider and drake are bound by the same pact, so they die on the same day. Neither has ever complained.',
  art: { icon: 'horned-reptile' } });
U('k_thane', 'Scale-Thane of Hollowpeak', 'cinder', 'common', 5, 5, 6, {
  sub: 'Warrior', text: '{Herald}: Deal 2 damage to the enemy Liege.',
  herald: { fx: [{ do: 'damage', to: 'enemyLiege', n: 2 }] },
  flavor: 'Three generations of pact-blood have given her scales on her forearms and a contempt for doors.',
  art: { icon: 'warhammer' } });
U('k_drake', 'Ash Drake', 'cinder', 'uncommon', 6, 5, 5, {
  sub: 'Dragon', text: '{Herald}: Deal 3 damage.',
  herald: { target: 'any', fx: [{ do: 'damage', to: 'target', n: 3 }] },
  flavor: 'Smaller than the Embered, and so much more eager to prove it.',
  art: { icon: 'dragon-head' } });
U('k_reaver', 'Reaver of the Burning Pass', 'cinder', 'rare', 6, 4, 4, {
  kw: ['swift', 'fury'], sub: 'Knight', text: '{Swift}. {Fury}',
  flavor: 'Saint-Calix fell in a single night. Its bells still ring, in the reavers\' saddlebags.',
  art: { icon: 'cloaked-figure-on-horseback' } });
U('k_wyrm', 'Embered Wyrm', 'cinder', 'rare', 7, 8, 8, {
  sub: 'Dragon', text: '{Herald}: Deal 2 damage to all other units.',
  herald: { fx: [{ do: 'damage', to: 'allOtherUnits', n: 2 }] },
  flavor: 'It swallowed a shard of the Lantern three centuries ago. It has been on fire ever since, and it has never once been cold.',
  art: { icon: 'spiked-dragon-head' } });
U('k_vaska', 'Margravine Vaska Cindermantle', 'cinder', 'legendary', 5, 5, 5, {
  sub: 'Sovereign', text: 'Whenever another friendly unit dies, deal 2 damage to the enemy Liege.',
  onAllyDeath: [{ do: 'damage', to: 'enemyLiege', n: 2 }],
  flavor: 'Named for the dragon the Saltmere witches drowned. She has never forgotten it, and Saltmere will never be allowed to.',
  art: { icon: 'warlord-helmet', halo: 2 } });
U('k_vorthrax', 'Vorthrax the Unbound', 'cinder', 'legendary', 9, 8, 8, {
  kw: ['swift'], sub: 'Dragon', text: '{Swift}. {Herald}: Deal 8 damage randomly split among all enemies.',
  herald: { fx: [{ do: 'missiles', n: 8 }] },
  flavor: 'The oldest of the Embered. No bloodline holds its pact. Every bloodline has tried.',
  art: { icon: 'wyvern', halo: 2 } });
R('k_bolt', 'Ember Bolt', 'cinder', 'common', 1, {
  text: 'Deal 2 damage.', target: 'any', fx: [{ do: 'damage', to: 'target', n: 2 }],
  flavor: 'The first thing a Hollowpeak child learns to make. The second is excuses.',
  art: { icon: 'flame' } });
R('k_edge', 'Pactsteel Edge', 'cinder', 'common', 1, {
  text: 'Give a friendly unit +3 Attack.', target: 'friendlyUnit', fx: [{ do: 'buff', to: 'target', atk: 3 }],
  flavor: 'Quench the blade in drake-blood and it will remember the fire forever.',
  art: { icon: 'relic-blade' } });
R('k_bloodpact', 'Blood Pact', 'cinder', 'uncommon', 0, {
  text: 'Destroy a friendly unit. Draw 3 cards.', target: 'friendlyUnit', fx: [{ do: 'destroy', to: 'target' }, { do: 'draw', n: 3 }],
  flavor: 'Every Cinder Pact has a price. The fine print is always written in someone else\'s blood.',
  art: { icon: 'dripping-sword' } });
R('k_ashfall', 'Ashfall', 'cinder', 'uncommon', 3, {
  text: 'Deal 2 damage to all units.', fx: [{ do: 'damage', to: 'allUnits', n: 2 }],
  flavor: 'When Hollowpeak exhales, the harvest fails three kingdoms away.',
  art: { icon: 'smoking-volcano' } });
R('k_warhorn', 'War-Horn of the Margraves', 'cinder', 'uncommon', 2, {
  text: 'Give all friendly units +1 Attack.', fx: [{ do: 'buff', to: 'allFriendlyUnits', atk: 1 }],
  flavor: 'Carved from the horn of an Embered that broke its pact. Blown, it still sounds furious.',
  art: { icon: 'mighty-horn' } });
R('k_breath', 'Dragonbreath', 'cinder', 'common', 4, {
  text: 'Deal 5 damage to a unit. Deal 1 damage to the enemy Liege.', target: 'anyUnit', fx: [{ do: 'damage', to: 'target', n: 5 }, { do: 'damage', to: 'enemyLiege', n: 1 }],
  flavor: 'The Margraves do not lay siege. They simply ask a dragon to look at the walls.',
  art: { icon: 'dragon-breath' } });
R('k_eruption', 'Eruption', 'cinder', 'rare', 7, {
  text: 'Deal 4 damage to all enemies.', fx: [{ do: 'damage', to: 'allEnemies', n: 4 }],
  flavor: '"Light belongs to those who can hold it." — creed of the Margraves',
  art: { icon: 'volcano' } });

/* ═════════════════════════ THE DROWNED CHOIR ═════════════════════════ */
U('d_lanternfish', 'Lantern-Fish', 'drowned', 'common', 1, 1, 1, {
  sub: 'Beast', text: '{Requiem}: Draw a card.',
  requiem: [{ do: 'draw', n: 1 }],
  flavor: 'Saltmere fishwives sell them as night-lamps. Their light shows only the past.',
  art: { icon: 'angler-fish', ground: 'waves' } });
U('d_crab', 'Mudlark Crab', 'drowned', 'common', 2, 1, 4, {
  kw: ['bulwark'], sub: 'Beast', text: '{Bulwark}',
  flavor: 'They nest in the helmets of the imperial guard, which is more than the guard ever did.',
  art: { icon: 'crab', ground: 'waves' } });
U('d_oarsman', 'Drowned Oarsman', 'drowned', 'common', 2, 2, 3, {
  sub: 'Drowned', text: '{Requiem}: Summon a 1/1 Drowned Thrall.',
  requiem: [{ do: 'summon', card: 'tok_thrall', n: 1 }],
  flavor: 'He still rows the galley to Ysmeret every night. He still arrives.',
  art: { icon: 'anchor', ground: 'waves' } });
U('d_apprentice', 'Tide-Witch Apprentice', 'drowned', 'common', 2, 2, 3, {
  sub: 'Witch', text: '{Herald}: {Fetter} an enemy unit.',
  herald: { target: 'enemyUnit', fx: [{ do: 'fetter', to: 'target' }] },
  flavor: 'The first lesson of the Brine Conclave: hold your breath. The second: hold theirs.',
  art: { icon: 'witch-face' } });
U('d_diver', 'Pearl-Diver of Saltmere', 'drowned', 'common', 3, 2, 3, {
  sub: 'Mortal', text: '{Herald}: Draw a card.',
  herald: { fx: [{ do: 'draw', n: 1 }] },
  flavor: 'Pearls, shards, and secrets. The dead pay in all three, if you sing them the right song.',
  art: { icon: 'oyster-pearl', ground: 'waves' } });
U('d_smuggler', 'Glass Bay Smuggler', 'drowned', 'common', 3, 4, 3, {
  kw: ['veiled'], sub: 'Mortal', text: '{Veiled}',
  flavor: 'Saltmere sold shards to the Concord and dragon-feed to the Margraves in the same week, and was paid twice for the same lie.',
  art: { icon: 'hooded-assassin' } });
U('d_cantor', 'Drowned Cantor', 'drowned', 'common', 3, 3, 3, {
  kw: ['drain'], sub: 'Drowned', text: '{Drain}',
  flavor: 'The imperial laws were kept in song, not ink. Beneath the bay, the Cantors are still singing them — and still enforcing them.',
  art: { icon: 'drowning', ground: 'waves' } });
U('d_wraith', 'Wraith of the Shallows', 'drowned', 'uncommon', 3, 1, 3, {
  kw: ['veiled', 'venom'], sub: 'Drowned', text: '{Veiled}. {Venom}',
  flavor: 'Fishermen call it the Cold Hand. They do not wade at night.',
  art: { icon: 'floating-ghost', ground: 'waves' } });
U('d_siren', 'Siren of the Glass Bay', 'drowned', 'uncommon', 4, 3, 5, {
  sub: 'Drowned', text: '{Herald}: Give an enemy unit -3 Attack.',
  herald: { target: 'enemyUnit', fx: [{ do: 'weaken', to: 'target', n: 3 }] },
  flavor: 'She does not lure sailors to their deaths. She lures them home. It is the same thing, now.',
  art: { icon: 'mermaid', ground: 'waves' } });
U('d_knight', 'Drowned Knight of Ysmeret', 'drowned', 'common', 4, 3, 5, {
  kw: ['bulwark'], sub: 'Drowned', text: '{Bulwark}. {Requiem}: Summon a 1/1 Drowned Thrall.',
  requiem: [{ do: 'summon', card: 'tok_thrall', n: 1 }],
  flavor: 'Sworn to guard the Emperor until the Lantern rises again. The oath did not say "alive."',
  art: { icon: 'skeleton', ground: 'waves' } });
U('d_tidecaller', 'Saltmere Tidecaller', 'drowned', 'common', 5, 4, 4, {
  sub: 'Witch', text: '{Herald}: Return an enemy unit to its owner\'s hand.',
  herald: { target: 'enemyUnit', fx: [{ do: 'bounce', to: 'target' }] },
  flavor: 'Everything goes out with the tide. Everything comes back.',
  art: { icon: 'trident', ground: 'waves' } });
U('d_galleon', 'The Salt Galleon', 'drowned', 'uncommon', 6, 5, 5, {
  sub: 'Vessel', text: '{Requiem}: Summon three 1/1 Drowned Thralls.',
  requiem: [{ do: 'summon', card: 'tok_thrall', n: 3 }],
  flavor: 'It sank in the Lanternfall with all hands. All hands are still aboard.',
  art: { icon: 'galleon', ground: 'waves' } });
U('d_leviathan', 'Leviathan of the Bay', 'drowned', 'rare', 7, 7, 7, {
  sub: 'Beast', text: '{Herald}: {Fetter} all enemy units.',
  herald: { fx: [{ do: 'fetter', to: 'allEnemyUnits' }] },
  flavor: 'It coils around the drowned palace like a dog around a bone, and it has been chewing for three hundred years.',
  art: { icon: 'sea-serpent', ground: 'waves' } });
U('d_brine', 'Mother Brine, Abbess-Below', 'drowned', 'legendary', 6, 4, 5, {
  sub: 'Witch', text: '{Herald}: Take control of an enemy unit with 3 or less Attack.',
  herald: { target: 'enemyUnit', filter: { maxAtk: 3 }, fx: [{ do: 'steal', to: 'target' }] },
  flavor: 'Eldest of the Brine Conclave, she has traded so many memories to the dead that she no longer remembers being alive.',
  art: { icon: 'tarot-02-the-high-priestess', halo: 2 } });
U('d_ysmay', 'Ysmay, Queen of the Drowned Choir', 'drowned', 'legendary', 8, 5, 7, {
  sub: 'Drowned', text: '{Herald}: Summon three random friendly units that died this game.',
  herald: { fx: [{ do: 'revive', n: 3 }] },
  flavor: 'Last Empress of Ysmeret. When the sea came in, she began to sing — and every soul in the city sang with her, and none of them stopped.',
  art: { icon: 'crowned-skull', halo: 2, ground: 'waves' } });
R('d_undertow', 'Undertow', 'drowned', 'common', 2, {
  text: 'Return an enemy unit to its owner\'s hand.', target: 'enemyUnit', fx: [{ do: 'bounce', to: 'target' }],
  flavor: 'The bay keeps what it wants. It returns the rest, eventually.',
  art: { icon: 'wave-crest' } });
R('d_memory', 'Memory of Salt', 'drowned', 'common', 3, {
  text: 'Draw 2 cards.', fx: [{ do: 'draw', n: 2 }],
  flavor: 'Every tidewitch carries a shell. Hold it to your ear and you will hear a memory she bought from the dead.',
  art: { icon: 'nautilus-shell' } });
R('d_tithe', 'Tithe of Breath', 'drowned', 'common', 4, {
  text: 'Deal 3 damage to a unit. Restore 3 Health to your Liege.', target: 'anyUnit', fx: [{ do: 'damage', to: 'target', n: 3 }, { do: 'heal', to: 'myLiege', n: 3 }],
  flavor: 'The dead do not need air. They merely miss it.',
  art: { icon: 'heart-drop' } });
R('d_coldtide', 'Cold Tide', 'drowned', 'uncommon', 3, {
  text: '{Fetter} all enemy units. Draw a card.', fx: [{ do: 'fetter', to: 'allEnemyUnits' }, { do: 'draw', n: 1 }],
  flavor: 'In the year of the Salt Embargo, the bay froze in midsummer, with a Concord fleet inside it.',
  art: { icon: 'icicles-aura' } });
R('d_dragbeneath', 'Drag Beneath', 'drowned', 'uncommon', 5, {
  text: 'Destroy an enemy unit.', target: 'enemyUnit', fx: [{ do: 'destroy', to: 'target' }],
  flavor: 'Vaskarith was the greatest dragon of its age. It weighed as much as a cathedral. The tide did not care.',
  art: { icon: 'kraken-tentacle' } });
R('d_callhome', 'Call Them Home', 'drowned', 'rare', 4, {
  text: 'Summon two random friendly units that died this game.', fx: [{ do: 'revive', n: 2 }],
  flavor: 'The Choir sings the names of the dead, and the dead, dutifully, answer.',
  art: { icon: 'raise-skeleton' } });
R('d_bayrises', 'The Bay Rises', 'drowned', 'rare', 5, {
  text: 'Deal 3 damage to all units. {Fetter} any that survive.', fx: [{ do: 'damage', to: 'allUnits', n: 3 }, { do: 'fetter', to: 'allUnits' }],
  flavor: 'It rose once and swallowed an empire. It has been patient since.',
  art: { icon: 'big-wave' } });
U('tok_thrall', 'Drowned Thrall', 'drowned', 'common', 1, 1, 1, { ...T, sub: 'Drowned', flavor: 'It remembers only that it was called.', art: { icon: 'shambling-zombie', ground: 'waves' } });

/* ═════════════════════════ THE FREE LANDS (neutral) ═════════════════════════ */
U('n_chandler', 'Tallow-Chandler', 'neutral', 'common', 1, 1, 1, {
  sub: 'Mortal', text: '{Herald}: Gain a Candle this turn.',
  herald: { fx: [{ do: 'candle', n: 1 }] },
  flavor: 'In the Second Dimming, a good candle is worth a good sword.',
  art: { icon: 'candle-holder' } });
U('n_hedgeknight', 'Hedge Knight', 'neutral', 'common', 2, 2, 3, {
  sub: 'Knight', text: '',
  flavor: 'No lord, no land, no lantern. Just a horse that is mostly paid for.',
  art: { icon: 'mounted-knight', ground: 'hills' } });
U('n_ratcatcher', 'Rat-Catcher', 'neutral', 'common', 2, 2, 1, {
  kw: ['venom'], sub: 'Mortal', text: '{Venom}',
  flavor: '"Rats, wolves, knights. It\'s all the same arsenic."',
  art: { icon: 'rat' } });
U('n_fool', 'Court Fool', 'neutral', 'uncommon', 2, 2, 2, {
  sub: 'Mortal', text: '{Herald}: Swap a unit\'s Attack and Health.',
  herald: { target: 'anyUnit', fx: [{ do: 'swap', to: 'target' }] },
  flavor: 'The only man in Solenne permitted to laugh at the Hierarch. Lately, he has not felt like it.',
  art: { icon: 'jester-hat' } });
U('n_militia', 'Village Militia', 'neutral', 'common', 3, 2, 4, {
  kw: ['bulwark'], sub: 'Soldier', text: '{Bulwark}',
  flavor: 'Pitchforks, pikes, and the certainty that nobody else is coming.',
  art: { icon: 'pikeman', ground: 'hills' } });
U('n_gargoyle', 'Stone Gargoyle', 'neutral', 'common', 3, 3, 2, {
  kw: ['ward'], sub: 'Construct', text: '{Ward}',
  flavor: 'Carved to frighten the Gloam away. It is beginning to suspect it was carved too late.',
  art: { icon: 'gargoyle' } });
U('n_wanderer', 'Gloam-Touched Wanderer', 'neutral', 'common', 3, 4, 4, {
  sub: 'Mortal', text: '{Vigil}: Your Liege takes 1 damage.',
  vigil: [{ do: 'damage', to: 'myLiege', n: 1 }],
  flavor: 'He walked out of the dark at Vell with no shadow and no memory, and he is very, very strong.',
  art: { icon: 'tarot-09-the-hermit' } });
U('n_seeker', 'Shard-Seeker', 'neutral', 'uncommon', 3, 2, 3, {
  sub: 'Mortal', text: '{Herald}: Draw a Rite from your deck.',
  herald: { fx: [{ do: 'tutor', kind: 'rite' }] },
  flavor: 'She can hear a shard humming from a league away. Lately, she hears them weeping.',
  art: { icon: 'old-lantern' } });
U('n_witch', 'Hedge-Witch of Vell', 'neutral', 'rare', 5, 3, 3, {
  sub: 'Witch', text: '{Herald}: Transform an enemy unit into a 1/1 Newt.',
  herald: { target: 'enemyUnit', fx: [{ do: 'transform', to: 'target', card: 'tok_newt' }] },
  flavor: '"Be glad it\'s a newt, Ser Knight. I was thinking of something with fewer legs."',
  art: { icon: 'cauldron' } });
U('n_captain', 'Free Company Captain', 'neutral', 'common', 4, 3, 4, {
  sub: 'Soldier', text: '{Herald}: Summon a 1/2 Pikeman with {Bulwark}.',
  herald: { fx: [{ do: 'summon', card: 'tok_pikeman', n: 1 }] },
  flavor: 'The Free Companies have fought for all four powers, often in the same war.',
  art: { icon: 'tattered-banner', ground: 'hills' } });
U('n_slayer', 'Wyrm-Slayer', 'neutral', 'uncommon', 4, 3, 3, {
  sub: 'Knight', text: '{Herald}: Destroy an enemy unit with 6 or more Attack.',
  herald: { target: 'enemyUnit', filter: { minAtk: 6 }, fx: [{ do: 'destroy', to: 'target' }] },
  flavor: 'Many claim the title. The Margraves keep a list of the ones who earned it, and hunt them.',
  art: { icon: 'ancient-sword' } });
U('n_plague', 'Plague-Doctor', 'neutral', 'uncommon', 3, 2, 3, {
  sub: 'Mortal', text: '{Herald}: Deal 1 damage to all other units.',
  herald: { fx: [{ do: 'damage', to: 'allOtherUnits', n: 1 }] },
  flavor: 'The Long Dusk brought a sickness that had no name. He has named it, catalogued it, and sold the cure twice.',
  art: { icon: 'plague-doctor-profile' } });
U('n_golem', 'Iron Golem of Ysmeret', 'neutral', 'common', 5, 5, 6, {
  sub: 'Construct', text: '',
  flavor: 'Imperial engineers built them to guard the Lantern\'s lamplighters. They are still waiting for the order to stand down.',
  art: { icon: 'rock-golem' } });
U('n_ogre', 'Barrow Ogre', 'neutral', 'common', 6, 6, 7, {
  sub: 'Giant', text: '',
  flavor: 'It came down from the hills when the shards began to dim, because the dark is easier to hunt in.',
  art: { icon: 'ogre', ground: 'hills' } });
U('n_lanternbearer', 'The Wandering Lanternbearer', 'neutral', 'legendary', 5, 4, 5, {
  kw: ['ward'], sub: 'Mortal', text: '{Ward}. {Vigil}: Draw a card.',
  vigil: [{ do: 'draw', n: 1 }],
  flavor: 'One in ten thousand can carry a shard without it fading. All four powers would kill to own one. All four already have.',
  art: { icon: 'lantern', halo: 2 } });
U('tok_pikeman', 'Pikeman', 'neutral', 'common', 1, 1, 2, { ...T, kw: ['bulwark'], sub: 'Soldier', text: '{Bulwark}', flavor: 'Paid by the day. Hopes to collect.', art: { icon: 'bordered-shield' } });
U('tok_newt', 'Newt', 'neutral', 'common', 1, 1, 1, { ...T, sub: 'Beast', flavor: 'Ribbit.', art: { icon: 'frog', ground: 'hills' } });
R('tok_light', 'The Lesser Light', 'neutral', 'common', 0, { ...T, text: 'Gain a Candle this turn.', fx: [{ do: 'candle', n: 1 }], flavor: 'A stub of candle, lit for the one who goes second.', art: { icon: 'candle-flame' } });

/* ═════════════════════════ THE GLOAM (campaign foes) ═════════════════════════ */
U('g_gloamling', 'Gloamling', 'gloam', 'common', 1, 1, 2, { ...T, kw: ['veiled'], sub: 'Gloam', text: '{Veiled}', flavor: 'A scrap of dusk that learned to want.', art: { icon: 'evil-eyes' } });
U('g_revenant', 'Hollow Revenant', 'gloam', 'common', 3, 3, 3, { ...T, sub: 'Gloam', text: '{Requiem}: Summon a Gloamling.', requiem: [{ do: 'summon', card: 'g_gloamling', n: 1 }], flavor: 'What the Gloam takes, it wears.', art: { icon: 'ghost-ally' } });
U('g_knight', 'Lampless Knight', 'gloam', 'uncommon', 4, 4, 4, { ...T, kw: ['drain'], sub: 'Gloam', text: '{Drain}', flavor: 'Once of the Gilded Sun. The sun went out.', art: { icon: 'brutal-helm' } });
U('g_shade', 'Shade of the Dimming', 'gloam', 'uncommon', 5, 5, 4, { ...T, kw: ['veiled'], sub: 'Gloam', text: '{Veiled}. {Herald}: Deal 2 damage to the enemy Liege.', herald: { fx: [{ do: 'damage', to: 'enemyLiege', n: 2 }] }, flavor: 'You notice it only when your candle gutters.', art: { icon: 'shadow-follower' } });
U('g_wyrm', 'Gloam-Wyrm', 'gloam', 'rare', 7, 7, 6, { ...T, kw: ['veiled'], sub: 'Dragon', text: '{Veiled}. {Herald}: Destroy an enemy unit with {Ward}.', herald: { target: 'enemyUnit', filter: { hasKw: 'ward' }, fx: [{ do: 'destroy', to: 'target' }] }, flavor: 'Vaskarith did not drown. It went somewhere darker.', art: { icon: 'sea-dragon' } });
R('g_snuff', 'Snuff the Light', 'gloam', 'common', 2, { ...T, text: 'Deal 3 damage to a unit. If it had {Ward}, destroy it.', target: 'anyUnit', fx: [{ do: 'snuff', to: 'target', n: 3 }], flavor: 'Pinch the wick. Listen to the hiss.', art: { icon: 'candle-skull' } });
R('g_longdusk', 'The Long Dusk', 'gloam', 'uncommon', 5, { ...T, text: 'Deal 2 damage to all enemies. Summon a Gloamling.', fx: [{ do: 'damage', to: 'allEnemies', n: 2 }, { do: 'summon', card: 'g_gloamling', n: 1 }], flavor: 'Eighty years without a true dawn. It is coming back.', art: { icon: 'evil-moon' } });
R('g_grasp', 'Grasp of the Gloam', 'gloam', 'uncommon', 4, { ...T, text: 'Take control of an enemy unit with 4 or less Attack.', target: 'enemyUnit', filter: { maxAtk: 4 }, fx: [{ do: 'steal', to: 'target' }], flavor: 'Not every soldier who walks into the dark is dragged.', art: { icon: 'shadow-grasp' } });
U('g_aurex', 'Aurex, the Lampless King', 'gloam', 'legendary', 9, 6, 8, {
  collectible: false, kw: ['drain'], sub: 'Sovereign', text: '{Drain}. {Herald}: Destroy all other units. Gain +1/+1 for each.',
  herald: { fx: [{ do: 'devour' }] },
  flavor: 'The Last Warden reached for the Lantern\'s heart to make himself a god. He broke it instead — and the dark it held back has made him a king.',
  art: { icon: 'overlord-helm', halo: 2 } });

/* ═════════════════════════ exports ═════════════════════════ */
for (const c of Object.values(DB)) {
  c.kw = c.kw || [];
}
export const CARDS = DB;
export const COLLECTIBLE = Object.values(DB).filter((c) => c.collectible);
export const card = (id) => DB[id];
export const KEYWORDS = {
  bulwark: ['Bulwark', 'Enemies must attack units with Bulwark first.'],
  swift: ['Swift', 'Can attack the turn it is played.'],
  ward: ['Ward', 'Prevents the first damage this would take.'],
  venom: ['Venom', 'Destroys any unit damaged by this.'],
  drain: ['Drain', 'Damage this deals restores that much Health to your Liege.'],
  veiled: ['Veiled', 'Cannot be attacked or targeted by enemies until it attacks.'],
  fury: ['Fury', 'Can attack twice each turn.'],
  bloom: ['Bloom', 'At the end of your turn, this gains +1/+1.'],
  herald: ['Herald', 'Happens when you play this card from your hand.'],
  requiem: ['Requiem', 'Happens when this unit dies.'],
  vigil: ['Vigil', 'Happens at the start of your turn.'],
  dusk: ['Dusk', 'Happens at the end of your turn.'],
  fetter: ['Fetter', 'A Fettered unit cannot attack during its next turn.'],
};
