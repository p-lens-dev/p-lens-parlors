/**
 * Works out about where each parlor is from its address, into
 * `data/approximate.jsonl`: the point 国土交通省's 位置参照情報 gives for the
 * block the address is in, or for its town where it gives none for the block.
 * It is worked out and not seen: it is never a parlor's `lat` and `lon`.
 *
 *   bun tools/approximate.ts <directory>     every parlor listed, the file written anew
 *
 * The directory holds the files of 街区レベル (24.0a) and 大字・町丁目レベル
 * (19.0b) of https://nlftp.mlit.go.jp/isj/ for every prefecture, as they are
 * downloaded, named `01-24.0a.zip`, `01-19.0b.zip` and so on; `unzip` reads
 * them. What was used of them is said in README.md, which is to be changed
 * with the editions here.
 */
import { join } from "node:path"

import { metres, type Place } from "./place"
import { isJson, type Json } from "./report"

const BLOCKS = "24.0a"
const TOWNS = "19.0b"

const DATA = join(import.meta.dir, "..", "data")

/** How far apart, in metres, points of one block's number may lie from their middle: further, and the number is of several places. */
const WIDEST_BLOCK = 300

type Precision = "block" | "town"

/** An address read against the towns there are: which one it is in, and what follows the town. */
type Addressed = { readonly id: string; readonly address: string; readonly city: string; readonly town: string; readonly part: string; readonly number: string | undefined }

const DIGITS = "〇一二三四五六七八九"

const VARIANTS: Readonly<Record<string, string>> = { ヶ: "ケ", ヵ: "カ", 之: "の", ノ: "の", 澤: "沢", 邊: "辺", 邉: "辺", 濱: "浜", 龍: "竜", 瀧: "滝", 檜: "桧" }

const numberOf = (kanji: string): number => {
  const [tens, ones] = kanji.includes("十") ? kanji.split("十") : [undefined, kanji]
  const digits = (text: string): number => Number([...text].map((digit) => DIGITS.indexOf(digit)).join("") || "0")
  return tens === undefined ? digits(ones ?? "") : (tens === "" ? 1 : digits(tens)) * 10 + digits(ones ?? "")
}

/** An address or a place's name as they are compared: widths, spaces, 大字 and 字, the ways a letter is written, and 条 and 丁目 in figures. */
const plain = (text: string): string =>
  text
    .normalize("NFKC")
    .replace(/(?<=\d)[‐‑–—―−ーｰ](?=\d)/g, "-")
    .replace(/\s/g, "")
    .replace(/([〇一二三四五六七八九十]+)(?=丁目|条)/g, (kanji) => String(numberOf(kanji)))
    .replace(/大字/g, "")
    .replace(/^字/, "")
    .replace(/[ヶヵ之ノ澤邊邉濱龍瀧檜]/g, (letter) => VARIANTS[letter] ?? letter)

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

/** The ways an address after its municipality may be read: as it is, with the first of its numbers as 丁目, and without 字. */
const readingsOf = (rest: string): readonly string[] => [rest, rest.replace(/^(.*?\D)(\d+)-(?=\d)/, "$1$2丁目"), rest.replace(/字/g, "")]

const addressedOf = (parlor: Json, cities: ReadonlyMap<string, ReadonlyMap<string, Place>>): Addressed | undefined => {
  const address = withoutDistrict(plain(String(parlor["address"])))
  const city = longestAt(address, cities.keys())
  const towns = city === undefined ? undefined : cities.get(city)
  if (city === undefined || towns === undefined) return undefined
  const found = readingsOf(address.slice(city.length).replace(/^字/, ""))
    .map((reading) => ({ reading, town: longestAt(reading, towns.keys()) ?? "" }))
    .reduce((best, next) => (next.town.length > best.town.length ? next : best))
  if (found.town === "") return undefined
  const [, part, number] = /^(\D*?)(\d+)/.exec(found.reading.slice(found.town.length).replace(/^字/, "")) ?? []
  return { id: String(parlor["id"]), address: `${String(parlor["prefecture"])}${String(parlor["address"])}`, city, town: found.town, part: part ?? "", number }
}

const keyOf = (city: string, town: string, part: string, number: string): string => [city, town, part, number].join("\n")

const rounded = (degrees: number): number => Math.round(degrees * 1e6) / 1e6

const lineOf = (addressed: Addressed, place: Place, precision: Precision): string =>
  JSON.stringify({ id: addressed.id, address: addressed.address, lat: rounded(place.lat), lon: rounded(place.lon), precision })

const directory = process.argv[2]
if (directory === undefined) throw new Error("bun tools/approximate.ts <directory of 位置参照情報>")

const listed = (await Promise.all(["parlors.jsonl", "unplaced.jsonl"].map((file) => Bun.file(join(DATA, file)).text())))
  .flatMap((text) => text.split("\n"))
  .filter((line) => line !== "")
  .map((line): unknown => JSON.parse(line))
  .filter((value): value is Json => isJson(value) && typeof value["address"] === "string")

const lines: string[] = []
for (let at = 1; at <= 47; at++) {
  const prefix = join(directory, String(at).padStart(2, "0"))
  const cities = new Map<string, Map<string, Place>>()
  let prefecture = ""
  for await (const row of rowsIn(`${prefix}-${TOWNS}.zip`)) {
    prefecture = row[1] ?? ""
    const city = withoutDistrict(plain(row[3] ?? ""))
    const towns = cities.get(city) ?? new Map<string, Place>()
    towns.set(plain(row[5] ?? ""), pointOf(row[6], row[7]))
    cities.set(city, towns)
  }
  const addressed = listed.filter((parlor) => parlor["prefecture"] === prefecture).flatMap((parlor) => ((found) => (found === undefined ? [] : [found]))(addressedOf(parlor, cities)))
  const towns = new Set(addressed.map(({ city, town }) => `${city}\n${town}`))
  const blocks = new Map<string, Place[]>()
  const names = new Map<string, string>()
  const plainly = (text: string): string => {
    const known = names.get(text)
    if (known !== undefined) return known
    const made = plain(text)
    names.set(text, made)
    return made
  }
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
    else if (town !== undefined) lines.push(lineOf(parlor, town, "town"))
  }
  console.log(`${prefecture}: ${addressed.length}`)
}
await Bun.write(join(DATA, "approximate.jsonl"), lines.sort().map((line) => `${line}\n`).join(""))
console.log(`${lines.length} of ${listed.length} parlors`)
