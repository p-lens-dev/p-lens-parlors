/**
 * Works out about where each parlor is from its address, into
 * `data/approximate.jsonl`: the point 国土交通省's 位置参照情報 gives for the
 * block the address is in, or for its town where it gives none for the block,
 * or the middle of its municipality's towns where its town cannot be told.
 * It is worked out and not seen: it is never a parlor's `lat` and `lon`.
 *
 *   bun tools/approximate.ts <directory>               every parlor listed, the file written anew
 *   bun tools/approximate.ts --missing <directory>     only parlors with no line for the address they have now,
 *                                                      the other lines left as they are; a prefecture whose
 *                                                      files are not in the directory is passed over
 *
 * The directory holds the files of 街区レベル (24.0a) and 大字・町丁目レベル
 * (19.0b) of https://nlftp.mlit.go.jp/isj/ for every prefecture, as they are
 * downloaded, named `01-24.0a.zip`, `01-19.0b.zip` and so on; `unzip` reads
 * them. What was used of them is said in README.md, which is to be changed
 * with the editions here.
 */
import { existsSync } from "node:fs"
import { join } from "node:path"

import { metres, type Place } from "./place"
import { isJson, type Json } from "./report"

const BLOCKS = "24.0a"
const TOWNS = "19.0b"

const DATA = join(import.meta.dir, "..", "data")

/** How far apart, in metres, points of one block's number may lie from their middle: further, and the number is of several places. */
const WIDEST_BLOCK = 300

type Precision = "block" | "town" | "municipality"

/** An address read against the towns there are: which one it is in, and what follows the town. */
type Addressed = { readonly id: string; readonly address: string; readonly city: string; readonly town: string; readonly part: string; readonly number: string | undefined }

const DIGITS = "〇一二三四五六七八九"

const VARIANTS: Readonly<Record<string, string>> = { ヶ: "ケ", ヵ: "カ", 之: "の", ノ: "の", 澤: "沢", 邊: "辺", 邉: "辺", 濱: "浜", 龍: "竜", 瀧: "滝", 檜: "桧", 餠: "餅", 惠: "恵", 曾: "曽", 諌: "諫" }

const numberOf = (kanji: string): number => {
  const [tens, ones] = kanji.includes("十") ? kanji.split("十") : [undefined, kanji]
  const digits = (text: string): number => Number([...text].map((digit) => DIGITS.indexOf(digit)).join("") || "0")
  return tens === undefined ? digits(ones ?? "") : (tens === "" ? 1 : digits(tens)) * 10 + digits(ones ?? "")
}

/** An address or a place's name as they are compared: widths, spaces, 大字 and 字, the ways a letter is written, 条 and 丁 in figures, and 丁目 as 丁, as 位置参照情報 writes some cities' towns (堺市's 向陵中町二丁). */
const plain = (text: string): string =>
  text
    .normalize("NFKC")
    .replace(/(?<=\d)[‐‑–—―−ーｰ](?=\d)/g, "-")
    .replace(/\s/g, "")
    .replace(/([〇一二三四五六七八九十]+)(?=丁|条)/g, (kanji) => String(numberOf(kanji)))
    .replace(/丁目/g, "丁")
    .replace(/大字/g, "")
    .replace(/^字/, "")
    .replace(/[ヶヵ之ノ澤邊邉濱龍瀧檜餠惠曾諌]/g, (letter) => VARIANTS[letter] ?? letter)

const withoutDistrict = (text: string): string => text.replace(/^[^市区町村\d]{1,6}郡/, "")

/** A file's rows, a line at a time: the files are too large to hold as text. */
async function* rowsIn(zip: string): AsyncGenerator<readonly string[]> {
  const unzip = Bun.spawn(["unzip", "-p", zip, "*.csv"], { stdout: "pipe", stderr: "inherit" })
  const decoder = new TextDecoder("shift_jis")
  let left = ""
  let heading = true
  for await (const chunk of unzip.stdout) {
    const lines = (left + decoder.decode(chunk, { stream: true })).split(/\r?\n/)
    left = lines.pop() ?? ""
    for (const line of lines) {
      if (!heading && line !== "") yield line.replace(/^"|"$/g, "").split('","')
      heading = false
    }
  }
  if (left !== "") yield left.replace(/^"|"$/g, "").split('","')
  if ((await unzip.exited) !== 0) throw new Error(`${zip} could not be read`)
}

const pointOf = (lat: string | undefined, lon: string | undefined): Place => ({ lat: Number(lat), lon: Number(lon) })

const middle = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b)
  const half = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? (sorted[half] as number) : ((sorted[half - 1] as number) + (sorted[half] as number)) / 2
}

const middleOf = (points: readonly Place[]): Place => ({ lat: middle(points.map((point) => point.lat)), lon: middle(points.map((point) => point.lon)) })

/** The longest of the names a text begins with. */
const longestAt = (text: string, names: Iterable<string>): string | undefined => {
  let found: string | undefined
  for (const name of names) if (name !== "" && text.startsWith(name) && name.length > (found?.length ?? 0)) found = name
  return found
}

/** The ways an address after its municipality may be read: as it is, with the first of its numbers as 丁, without 字, and, as 京都 writes one, from the town that follows the streets it is reached by (中立売千本東入丹波屋町). */
const readingsOf = (rest: string): readonly string[] => [rest, rest.replace(/^(.*?\D)(\d+)-(?=\d)/, "$1$2丁"), rest.replace(/字/g, ""), rest.replace(/^.*(?:[東西]入[るル]?|上[るル]|下[るル])/, "")]

/** A town as an address may name it: its name in 位置参照情報, and the point given for it. */
type Town = { readonly name: string; readonly place: Place }

/** The names an address may give a town by: its own, and, where it ends in 町 or has 町 before its 丁, that name without the 町 (古和釜町 as 古和釜, 東野田町3丁 as 東野田3丁). */
const namesOf = (name: string): readonly string[] => ((short) => (short === name ? [name] : [name, short]))(name.replace(/町(?=\d+丁$|$)/, ""))

/** A city's towns with a town put in under every name an address may give it, a name a town has as its own never given to another. */
const withTown = (towns: Map<string, Town>, town: Town): void => {
  for (const name of namesOf(town.name)) if (name === town.name || !towns.has(name)) towns.set(name, town)
}

/** The municipality an address begins with, as 位置参照情報 names it. */
const cityOf = (parlor: Json, cities: ReadonlyMap<string, ReadonlyMap<string, Town>>): string | undefined => longestAt(withoutDistrict(plain(String(parlor["address"]))), cities.keys())

/** The middle of a municipality's towns, for an address whose town could not be told. */
const municipalityOf = (towns: ReadonlyMap<string, Town>): Place => middleOf([...new Map([...towns.values()].map((town) => [town.name, town.place])).values()])

const addressedOf = (parlor: Json, cities: ReadonlyMap<string, ReadonlyMap<string, Town>>): Addressed | undefined => {
  const address = withoutDistrict(plain(String(parlor["address"])))
  const city = longestAt(address, cities.keys())
  const towns = city === undefined ? undefined : cities.get(city)
  if (city === undefined || towns === undefined) return undefined
  const found = readingsOf(address.slice(city.length).replace(/^字/, ""))
    .map((reading) => ({ reading, town: longestAt(reading, towns.keys()) ?? "" }))
    .reduce((best, next) => (next.town.length > best.town.length ? next : best))
  const town = towns.get(found.town)
  if (found.town === "" || town === undefined) return undefined
  const [, part, number] = /^(\D*?)(\d+)/.exec(found.reading.slice(found.town.length).replace(/^字/, "")) ?? []
  return { id: String(parlor["id"]), address: `${String(parlor["prefecture"])}${String(parlor["address"])}`, city, town: town.name, part: part ?? "", number }
}

/**
 * Puts into a prefecture's cities the towns 街区レベル has and 大字・町丁目レベル
 * does not, each at the middle of its blocks: some towns (大阪市北区曽根崎) are
 * in the one alone.
 */
const withBlockTowns = async (zip: string, cities: Map<string, Map<string, Town>>, plainly: (text: string) => string): Promise<void> => {
  const found = new Map<string, { readonly city: string; readonly town: string; readonly points: Place[] }>()
  for await (const row of rowsIn(zip)) {
    const city = withoutDistrict(plainly(row[1] ?? ""))
    const town = plainly(row[2] ?? "")
    if (cities.get(city)?.get(town)?.name === town) continue
    const key = `${city}\n${town}`
    const known = found.get(key)
    if (known === undefined) found.set(key, { city, town, points: [pointOf(row[8], row[9])] })
    else known.points.push(pointOf(row[8], row[9]))
  }
  for (const { city, town, points } of found.values()) {
    const towns = cities.get(city) ?? new Map<string, Town>()
    withTown(towns, { name: town, place: middleOf(points) })
    cities.set(city, towns)
  }
}

const keyOf = (city: string, town: string, part: string, number: string): string => [city, town, part, number].join("\n")

const rounded = (degrees: number): number => Math.round(degrees * 1e6) / 1e6

const lineOf = (addressed: Addressed, place: Place, precision: Precision): string =>
  JSON.stringify({ id: addressed.id, address: addressed.address, lat: rounded(place.lat), lon: rounded(place.lon), precision })

/** Which parlors are worked out: every one, or those with no line for the address they have now. */
type Reach = "all" | "missing"

const args = process.argv.slice(2)
const reach: Reach = args.includes("--missing") ? "missing" : "all"
const directory = args.find((arg) => !arg.startsWith("--"))
if (directory === undefined) throw new Error("bun tools/approximate.ts [--missing] <directory of 位置参照情報>")

const addressOf = (parlor: Json): string => `${String(parlor["prefecture"])}${String(parlor["address"])}`

const listed = (await Promise.all(["parlors.jsonl", "unplaced.jsonl"].map((file) => Bun.file(join(DATA, file)).text())))
  .flatMap((text) => text.split("\n"))
  .filter((line) => line !== "")
  .map((line): unknown => JSON.parse(line))
  .filter((value): value is Json => isJson(value) && typeof value["address"] === "string")

const present = new Map(listed.map((parlor) => [String(parlor["id"]), addressOf(parlor)]))

/** Whether a line says where a listed parlor's present address is. */
const isCurrent = (line: string): boolean => ((value: unknown) => isJson(value) && present.get(String(value["id"])) === value["address"])(JSON.parse(line))

/** The lines there are that still hold; none when every parlor is worked out anew. */
const kept: readonly string[] =
  reach === "all"
    ? []
    : (await Bun.file(join(DATA, "approximate.jsonl")).text())
        .split("\n")
        .filter((line) => line !== "" && isCurrent(line))
const known = new Set(kept.map((line) => String((JSON.parse(line) as Json)["id"])))
const wanted = listed.filter((parlor) => !known.has(String(parlor["id"])))

const lines: string[] = [...kept]
for (let at = 1; at <= 47; at++) {
  const prefix = join(directory, String(at).padStart(2, "0"))
  if (reach === "missing" && !existsSync(`${prefix}-${TOWNS}.zip`)) continue
  const cities = new Map<string, Map<string, Town>>()
  let prefecture = ""
  for await (const row of rowsIn(`${prefix}-${TOWNS}.zip`)) {
    prefecture = row[1] ?? ""
    const city = withoutDistrict(plain(row[3] ?? ""))
    const towns = cities.get(city) ?? new Map<string, Town>()
    withTown(towns, { name: plain(row[5] ?? ""), place: pointOf(row[6], row[7]) })
    cities.set(city, towns)
  }
  const here = wanted.filter((parlor) => parlor["prefecture"] === prefecture)
  if (here.length === 0) continue
  const names = new Map<string, string>()
  const plainly = (text: string): string => {
    const known = names.get(text)
    if (known !== undefined) return known
    const made = plain(text)
    names.set(text, made)
    return made
  }
  if (here.some((parlor) => addressedOf(parlor, cities) === undefined)) await withBlockTowns(`${prefix}-${BLOCKS}.zip`, cities, plainly)
  const addressed = here.flatMap((parlor) => ((found) => (found === undefined ? [] : [found]))(addressedOf(parlor, cities)))
  const towns = new Set(addressed.map(({ city, town }) => `${city}\n${town}`))
  const blocks = new Map<string, Place[]>()
  for await (const row of rowsIn(`${prefix}-${BLOCKS}.zip`)) {
    const city = withoutDistrict(plainly(row[1] ?? ""))
    const town = plainly(row[2] ?? "")
    if (!towns.has(`${city}\n${town}`)) continue
    const number = /^\d+/.exec((row[4] ?? "").normalize("NFKC"))?.[0]
    if (number === undefined) continue
    for (const part of new Set([plainly(row[3] ?? ""), ""])) {
      const key = keyOf(city, town, part, number)
      const points = blocks.get(key)
      if (points === undefined) blocks.set(key, [pointOf(row[8], row[9])])
      else points.push(pointOf(row[8], row[9]))
    }
  }
  for (const parlor of addressed) {
    const points = parlor.number === undefined ? undefined : blocks.get(keyOf(parlor.city, parlor.town, parlor.part, parlor.number))
    const block = points === undefined ? undefined : middleOf(points)
    const isOne = points !== undefined && block !== undefined && points.every((point) => metres(point, block) <= WIDEST_BLOCK)
    const town = cities.get(parlor.city)?.get(parlor.town)
    if (isOne && block !== undefined) lines.push(lineOf(parlor, block, "block"))
    else if (town !== undefined) lines.push(lineOf(parlor, town.place, "town"))
  }
  const told = new Set(addressed.map((parlor) => parlor.id))
  for (const parlor of here.filter((each) => !told.has(String(each["id"])))) {
    const city = cityOf(parlor, cities)
    const towns = city === undefined ? undefined : cities.get(city)
    if (towns !== undefined) lines.push(JSON.stringify({ id: String(parlor["id"]), address: addressOf(parlor), lat: rounded(municipalityOf(towns).lat), lon: rounded(municipalityOf(towns).lon), precision: "municipality" }))
  }
  console.log(`${prefecture}: ${here.length}`)
}
await Bun.write(join(DATA, "approximate.jsonl"), lines.sort().map((line) => `${line}\n`).join(""))
const placed = new Set(lines.map((line) => String((JSON.parse(line) as Json)["id"])))
const left = wanted.filter((parlor) => !placed.has(String(parlor["id"])))
console.log(`${lines.length} of ${listed.length} parlors, ${lines.length - kept.length} worked out now`)
for (const parlor of left) console.log(`not worked out: ${String(parlor["id"])} ${addressOf(parlor)}`)
