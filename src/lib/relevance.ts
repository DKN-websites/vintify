/**
 * Is a listing really what was searched for? Marketplaces pad results with other items (socks in a
 * hoodie search), and valuing those as a hoodie makes fake "deals". Words are matched loosely:
 * plurals, small typos and different names for the same garment all count.
 */
const SAME = [
  ["jumper", "sweater", "knit", "knitwear", "knitted", "pullover", "crewneck"], ["hoodie", "hoody", "hooded", "hoodies"], ["sweatshirt", "sweater", "crewneck", "jumper"],
  ["trousers", "pants", "chinos", "trouser"], ["joggers", "jogger", "sweatpants", "trackies", "tracksuit"], ["trainers", "sneakers", "shoes", "trainer"],
  ["tshirt", "tee", "tees"], ["jacket", "coat", "jkt", "windbreaker", "puffer", "parka", "bomber"], ["gilet", "vest", "bodywarmer"], ["jeans", "jean", "denim"],
  ["bag", "handbag", "tote", "backpack", "rucksack"], ["cap", "hat", "beanie"], ["shirt", "overshirt"], ["polo", "poloshirt"],
];
const FILLER = new Set(["the", "a", "and", "with", "for", "in", "of", "size", "mens", "womens", "men", "women", "ladies", "vintage", "retro", "uk", "new", "used", "y2k", "90s", "80s", "xs", "s", "m", "l", "xl", "xxl", "small", "medium", "large"]);
/** Not the garment itself, or not one to resell as an adult item. Ignored when the search asks for it. */
const NOT_IT = ["kids", "childrens", "toddler", "infant", "boys", "girls", "keyring", "sticker", "stickers", "poster", "bundle", "joblot", "socks", "sock", "boxers", "spares"];

const clean = (s: string) => s.toLowerCase().replace(/t[\s-]shirt/g, "tshirt").replace(/['’.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const tokens = (s: string) => clean(s).split(" ").filter(Boolean);
const stem = (w: string) => (w.length > 3 ? w.replace(/(?<=(?:sh|ch|x|ss))es$|(?<!s)s$/, "") : w);

/** One letter added, dropped, changed or swapped with its neighbour. */
function near(a: string, b: string) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const matches = (want: string, have: string[], joined: string) =>
  have.some((h) => near(stem(want), stem(h))) || (want.length >= 5 && joined.includes(want))
  || SAME.some((set) => set.includes(want) && have.some((h) => set.includes(h)));

/** True when the listing has (nearly) every important word of the search and isn't an accessory, kids' item or bundle. */
export function isMatch(query: string, title: string, brand?: string | null) {
  const want = tokens(query).filter((w) => !FILLER.has(w));
  const have = tokens(`${title} ${brand ?? ""}`);
  const asked = tokens(query).map(stem);
  if (tokens(title).some((w) => NOT_IT.includes(w) && !asked.includes(stem(w)))) return false;
  if (!want.length) return true;
  const joined = have.join("");
  const missing = want.filter((w) => !matches(w, have, joined));
  // Short titles often leave a word out, so long searches may miss one, but never what the item is.
  const type = want.findLast((w) => SAME.some((s) => s.includes(w)));
  if (type && missing.includes(type)) return false;
  return missing.length <= (want.length >= 3 ? 1 : 0);
}
