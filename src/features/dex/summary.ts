import type { Entry } from "./resolve";

// Original field notes. Never show a base-form description on an alternate form.
const notes: Record<string, string> = {
  bulbasaur:
    "The seed it carries from birth grows along with it. On sunny days, the young Pokémon can live on the energy the seed stores.",
  ivysaur:
    "As the bud on its back grows heavier, its legs grow stronger. A sweet scent signals that the flower is almost ready to open.",
  venusaur:
    "It turns its enormous flower toward the sun to gather energy. The flower releases a scent that calms nearby Pokémon.",
  charmander:
    "The flame on its tail is a window into its health. It burns brightly when Charmander is strong and dwindles when it’s tired.",
  charmeleon:
    "A tough opponent brings out its fighting spirit. As it heats up, the flame on its tail can turn pale blue.",
  charizard:
    "It searches the skies for strong opponents. Its breath can melt stone, yet it holds back against a weaker rival.",
  squirtle:
    "The curved shell helps it glide through water. On land, it can pull inside and send a jet of water back at an attacker.",
  wartortle:
    "The soft fur on its ears and tail helps it balance as it swims. Its long, fluffy tail is a symbol of longevity.",
  blastoise:
    "It plants its feet before firing the two water cannons in its shell. Their powerful recoil could otherwise knock it off balance.",
  pikachu:
    "The red patches on its cheeks store electricity. Watch for tiny sparks when it’s startled or ready to defend itself.",
  raichu: "Its long tail doubles as a ground wire, letting it drain excess electricity into the earth.",
  vulpix:
    "It starts life with a single white tail. As it grows, that tail branches into six warm, curling tips.",
  psyduck:
    "A splitting headache can unleash its psychic power. When the pain fades, it often has no memory of what happened.",
  meowth:
    "A glint in the dark can catch its eye from far away. It pads silently through the night in search of shiny treasures.",
  slowpoke:
    "It dips its tail into the water and waits for a bite. Sometimes it takes a while to notice that a fish has latched on.",
  gastly: "Almost all of its body is gas. A gust can scatter it, so it seeks shelter when the wind picks up.",
  haunter:
    "Solid walls offer little protection from this ghost. It can drift straight through them to follow its prey.",
  gengar:
    "It slips into another creature’s shadow to stay out of sight. A sudden chill can give away its hiding place.",
  magikarp: "Its splashes look impressive, but even a gentle current can carry this weak swimmer away.",
  gyarados:
    "The usually helpless Magikarp becomes a fierce swimmer. Once Gyarados flies into a rage, it can leave entire towns in ruins.",
  lapras:
    "It carries travelers across the sea on its broad back. Its calls help a scattered group find one another.",
  ditto:
    "It rearranges its cells to copy what it sees. Transforming from memory is trickier and can leave a few details out of place.",
  eevee:
    "Its unusual genetic makeup lets it adapt to many environments. Eight different evolutions are known, from aquatic Vaporeon to leafy Leafeon.",
  vaporeon: "Its cells are so much like water that it can slip into a pool and disappear from view.",
  jolteon:
    "Static builds up between its hairs. When threatened, it can stiffen the fur into sharp, electrically charged needles.",
  flareon:
    "Its fluffy collar helps release heat from a flame sac inside its body. It warms the air it breathes in before blowing it back as fire.",
  snorlax: "After a huge meal, it can fall asleep almost anywhere. Even a busy road can become its bed.",
  dragonite:
    "Despite its size, it can circle the globe in less than a day. Sailors tell stories of it guiding lost ships to land.",
  mewtwo:
    "Created through experiments on Mew’s genes, it can hold itself still while concentrating immense psychic power.",
  mew: "It can vanish from sight and learn an extraordinary range of moves. Its genetic material holds clues to the origins of other Pokémon.",
  espeon:
    "The fine hairs on its body pick up tiny changes in the air, helping it anticipate an opponent’s next move.",
  umbreon:
    "Moonlight makes the rings on its coat glow. It waits quietly in the dark for the right moment to spring.",
  leafeon:
    "Like a plant, it makes energy from sunlight. A resting Leafeon is often hard at work turning light into fresh air.",
  glaceon: "It can chill the air around its body until moisture freezes into glittering crystals.",
  sylveon:
    "Its ribbonlike feelers can soothe anger. It often wraps one around its Trainer’s arm as they walk.",
  mimikyu:
    "It hides beneath a handmade disguise modeled on Pikachu. The costume is its way of trying to make friends.",
  lucario:
    "It senses the aura of living things. Even out of sight, a change in another creature’s emotions can reach it.",
  greninja: "It compresses water into spinning blades and throws them with the precision of a ninja.",
  minior:
    "A rocky shell forms around its bright core high in the atmosphere. Once the shell grows too heavy, it falls to earth.",
  sawsbuck:
    "The plants on its antlers change with the seasons. In spring they bloom, and in autumn they turn vivid shades of red.",
  torterra:
    "Small Pokémon can make their homes among the trees and rocks on its back. A moving hillside might actually be a traveling Torterra.",
  morpeko:
    "It keeps seeds tucked away in its fur. When hunger catches up with it, its color and temperament change in an instant.",
};
const formNotes: Record<string, string> = {
  "vulpix-alola":
    "High on snowy peaks, it cools the air with its breath. The ice crystals it creates glitter around its six white tails.",
  "raichu-alola":
    "It rides its own tail like a surfboard, using psychic power to glide just above the ground.",
  "charizard-mega-x":
    "Mega Evolution turns its scales black and kindles blue flames that curl from the sides of its mouth.",
  "charizard-mega-y":
    "Its longer wings carry it high into the sky. Drought brings harsh sunlight to the battlefield when it arrives.",
  "gengar-mega":
    "Only part of Mega Gengar is visible above the ground. It can slip between dimensions to ambush its prey.",
  "zorua-hisui":
    "It uses ghostly illusions to take on the appearance of others, often drawing on painful memories.",
  "calyrex-shadow":
    "Riding Spectrier, Calyrex can race through the night and use its psychic power to guide the spectral steed.",
  "calyrex-ice":
    "Calyrex takes the reins of Glastrier. Together they can turn the surrounding moisture into a great lance of ice.",
};
const abilities: Record<string, string> = {
  Levitate: "It floats clear of most Ground-type attacks.",
  "Swift Swim": "Rain doubles its Speed in battle.",
  Overgrow: "Its Grass-type moves grow stronger when its health runs low.",
  Blaze: "Its Fire-type moves grow stronger when its health runs low.",
  Torrent: "Its Water-type moves grow stronger when its health runs low.",
  Chlorophyll: "Strong sunlight doubles its Speed in battle.",
  "Keen Eye": "An opponent can’t lower its accuracy.",
  Intimidate: "Its arrival in battle can lower the opposing side’s Attack.",
  Swarm: "Its Bug-type moves hit harder when its health runs low.",
  Pressure: "An opponent uses extra move points to target it.",
  Sturdy: "At full health it can survive a hit that would knock it out.",
  "Run Away": "It can escape a wild encounter even when its rival is faster.",
  "Thick Fat": "Its insulation halves the damage it takes from Fire and Ice moves.",
  "Poison Point": "A rival that touches it risks getting poisoned.",
  "Shed Skin": "It can shake off a status condition by shedding its skin.",
  Static: "An attacker that touches it risks paralysis.",
  "Inner Focus": "It can keep moving through attacks that would make others flinch.",
  Guts: "Even a burn or paralysis can raise its Attack.",
  "Flash Fire": "Being hit by fire can power up its own Fire-type moves.",
  "Water Absorb": "Water-type moves restore its health instead of harming it.",
  "Natural Cure": "Switching out of battle clears its status condition.",
  Pickup: "It sometimes finds an item after a battle.",
  "Hyper Cutter": "Its opponents can’t lower its Attack.",
  "Rock Head": "It avoids recoil from moves such as Double-Edge.",
  Insomnia: "Its ability keeps it awake even against sleep-inducing moves.",
  "Own Tempo": "It resists confusion in battle.",
  "Sand Veil": "A sandstorm makes it harder to hit.",
  Limber: "Its flexibility protects it from paralysis.",
  "Volt Absorb": "It can turn an incoming Electric-type move into restored health.",
  "Leaf Guard": "Strong sunlight protects it from many status conditions.",
  "Flame Body": "A rival that touches it risks a burn.",
  "Battle Armor": "Its armor protects it from critical hits.",
};
export function summary(e: Entry) {
  const note = e.form === "base" && !e.baseOnly ? notes[e.slug] : formNotes[e.slug + "-" + e.form];
  if (note) return note;
  const size =
    e.dm && e.hg
      ? ` measures ${String(e.dm / 10)} m and weighs ${String(e.hg / 10)} kg`
      : " has a place in the National Pokédex";
  const effect = abilities[e.ability];
  const ability = effect ? " " + effect : e.ability ? ` It can have the ability ${e.ability}.` : "";
  return `The ${e.genus}${size}.${ability}`;
}
