/** Turns what was really found in a photo into what a company could learn from it. Nothing is added that was not found. */
export const TOPICS = ['food', 'vehicle', 'pets', 'tech', 'fashion', 'travel', 'sport', 'home'] as const;
export type Topic = (typeof TOPICS)[number];

/** Words in the object model's English names. The first group that matches is used. */
const WORDS: [Topic, RegExp][] = [
  ['pets', /\b(terrier|retriever|spaniel|hound|poodle|collie|shepherd|sheepdog|husky|pug|chihuahua|bulldog|mastiff|schnauzer|corgi|beagle|dalmatian|rottweiler|doberman|malamute|pomeranian|papillon|samoyed|chow|tabby|(tiger|persian|siamese|egyptian) cat|hamster|goldfish|guinea pig|dog sled)\b/],
  ['food', /\b(pizza|cheeseburger|hotdog|burrito|bagel|pretzel|french loaf|meat loaf|guacamole|carbonara|ice cream|ice lolly|trifle|chocolate sauce|espresso|coffeepot|coffee mug|cup|red wine|beer (glass|bottle)|wine bottle|eggnog|consomme|hot pot|plate|restaurant|bakery|banana|orange|lemon|strawberry|pineapple|pomegranate|fig|custard apple|wok|frying pan|soup bowl)\b/],
  ['vehicle', /\b(sports car|convertible|minivan|jeep|cab|limousine|racer|beach wagon|pickup|minibus|motor scooter|moped|mountain bike|bicycle-built-for-two|car (wheel|mirror)|grille|crash helmet|gas pump)\b/],
  ['tech', /\b(laptop|notebook|desktop computer|hand-held computer|screen|monitor|computer keyboard|mouse|cellular telephone|ipod|modem|printer|hard disc|joystick|television|reflex camera|polaroid camera|loudspeaker|remote control|digital watch)\b/],
  ['sport', /\b(soccer ball|basketball|volleyball|tennis ball|golf ball|ping-pong ball|rugby ball|baseball|racket|dumbbell|barbell|ski|snorkel|scuba diver|punching bag|parallel bars|horizontal bar|swimming trunks|running shoe)\b/],
  ['travel', /\b(alp|valley|volcano|cliff|lakeside|seashore|promontory|coral reef|stupa|monastery|palace|castle|church|mosque|suspension bridge|mountain tent|sleeping bag|backpack|airliner|canoe|gondola|speedboat)\b/],
  ['fashion', /\b(jean|jersey|sweatshirt|cardigan|trench coat|fur coat|suit|gown|miniskirt|sarong|abaya|kimono|sandal|loafer|cowboy boot|clog|sunglass(es)?|necklace|purse|lipstick|perfume|hair spray|wig|bow tie|windsor tie|stole)\b/],
  ['home', /\b(studio couch|sofa|table lamp|lampshade|bookcase|wardrobe|chiffonier|dining table|rocking chair|four-poster|crib|cradle|refrigerator|microwave|washer|dishwasher|stove|toaster|vacuum|quilt|pillow|window shade|flowerpot|pot|vase)\b/],
];

export function topicOf(name: string): Topic | null {
  const label = name.toLowerCase();
  return WORDS.find(([, words]) => words.test(label))?.[0] ?? null;
}

export type Finding =
  | { kind: 'where' | 'when' | 'device' | 'app' | 'identity' | 'words' | 'guess'; value: string }
  | { kind: 'object'; value: string; topic: Topic | null };

interface Found {
  tags: { coordinates: { lat: number; lon: number; placeholder: boolean } | null; places: string[]; taken?: string; camera?: string; lens?: string; software?: string; owner?: string; serial?: string };
  words: { lines: string[]; places: string[] } | null;
  guess: string | null;
  objects: { name: string; score: number }[] | null;
}
/** Below this the object model is too unsure for an example. */
export const WEAK = 0.2;

export function findingsOf({ tags, words, guess, objects }: Found): Finding[] {
  const list: Finding[] = [];
  const add = (kind: Exclude<Finding['kind'], 'object'>, ...parts: (string | undefined | null)[]) => {
    const value = parts.filter(Boolean).join(', ');
    if (value) list.push({ kind, value: value.length > 160 ? `${value.slice(0, 159)}…` : value });
  };
  const at = tags.coordinates;
  add('where', at && !at.placeholder ? `${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}` : null, ...tags.places);
  add('when', tags.taken);
  add('device', tags.camera, tags.lens);
  add('app', tags.software);
  add('identity', tags.owner, tags.serial);
  add('words', ...(words?.places.length ? words.places : (words?.lines ?? []).slice(0, 4)));
  add('guess', guess);
  const best = objects?.[0];
  if (best && best.score >= WEAK) list.push({ kind: 'object', value: best.name, topic: topicOf(best.name) });
  return list;
}
