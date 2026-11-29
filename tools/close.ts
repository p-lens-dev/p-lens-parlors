/**
 * Moves a parlor that has closed out of the list into `closed.jsonl`, whole,
 * with the day it closed where that is known. A person runs it, having read
 * what says so: a parlor leaves the list by nobody's report alone.
 *
 *   bun tools/close.ts --id <id> [--closed YYYY-MM-DD] [--checked YYYY-MM-DD]
 *   bun tools/close.ts --issue <number> [--closed YYYY-MM-DD]
 *
 * By an issue, the parlor, the day it was seen gone, the day it closed where
 * the report says one and the report are the issue's; `--closed` says another. A parlor that was never there — listed twice, or a map's old
 * element — is no closing: its line is removed instead. It writes `data/`
 * and runs the check, puts everything back where that fails, and commits
 * nothing.
 *
 * Reads GITHUB_REPOSITORY (default p-lens-dev/p-lens-parlors).
 */
import { join } from "node:path"

import { featureOf, type Issue, type Json } from "./report"

const ROOT = join(import.meta.dir, "..")
const REPOSITORY = process.env["GITHUB_REPOSITORY"] ?? "p-lens-dev/p-lens-parlors"
const LISTED = ["parlors.jsonl", "unplaced.jsonl"] as const
const CLOSED = "closed.jsonl"
const DAY = /^\d{4}-\d{2}-\d{2}$/

const fail = (why: string): never => {
  console.error(why)
  process.exit(1)
}

const given = (name: string): string | undefined => ((at) => (at === -1 ? undefined : process.argv[at + 1]))(process.argv.indexOf(`--${name}`))

const dayGiven = (name: string): string | undefined => {
  const day = given(name)
  return day === undefined || DAY.test(day) ? day : fail(`--${name} は YYYY-MM-DD で書く: ${day}`)
}

/** What is said of a closing: whose, the day it was seen, and the report that said so, where one did. */
type Said = { readonly id: string; readonly checked: string; readonly closed: string | undefined; readonly submission: string | undefined }

const saidByIssue = async (number: string): Promise<Said> => {
  const response = await fetch(`https://api.github.com/repos/${REPOSITORY}/issues/${number}`, { headers: { accept: "application/vnd.github+json", "user-agent": "p-lens-parlors-close" } })
  if (!response.ok) return fail(`#${number} が読めない: ${response.status}`)
  const read = featureOf((await response.json()) as Issue, "gone")
  if (typeof read === "string") return fail(`#${number}: ${read}`)
  const goneOn = read.observation["goneOn"]
  return { id: String(read.subject["id"]), checked: String(read.provenance["observedOn"]), closed: typeof goneOn === "string" ? goneOn : undefined, submission: String(read.properties["id"]) }
}

const textOf = async (file: string): Promise<string> => ((source) => source.exists().then((there) => (there ? source.text() : "")))(Bun.file(join(ROOT, "data", file)))

const write = (file: string, text: string): Promise<number> => Bun.write(join(ROOT, "data", file), text)

const linesOf = (text: string): readonly string[] => text.split("\n").filter((line) => line !== "")

const issue = given("issue")
const id = given("id")
const said = issue !== undefined ? await saidByIssue(issue) : id !== undefined ? { id, checked: dayGiven("checked") ?? new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" }), closed: undefined, submission: undefined } : fail("--issue か --id が要る")
const closed = dayGiven("closed") ?? said.closed

const before = new Map(await Promise.all([...LISTED, CLOSED].map(async (file) => [file, await textOf(file)] as const)))
const idOf = (line: string): unknown => (JSON.parse(line) as Json)["id"]
const file = LISTED.find((each) => linesOf(before.get(each) ?? "").some((line) => idOf(line) === said.id)) ?? fail(`${said.id} が一覧にない`)
const parlor = JSON.parse(linesOf(before.get(file) ?? "").find((line) => idOf(line) === said.id) ?? "{}") as Json

const submissions = [...(Array.isArray(parlor["submissions"]) ? (parlor["submissions"] as string[]) : []), ...(said.submission === undefined ? [] : [said.submission])]
const { checked: _checked, submissions: _submissions, ...kept } = parlor
const line = JSON.stringify({ ...kept, ...(closed === undefined ? {} : { closed }), checked: said.checked, ...(submissions.length === 0 ? {} : { submissions }) })

await write(file, linesOf(before.get(file) ?? "").filter((each) => idOf(each) !== said.id).map((each) => `${each}\n`).join(""))
await write(CLOSED, [...linesOf(before.get(CLOSED) ?? ""), line].map((each) => `${each}\n`).join(""))

if ((await Bun.spawn(["bun", join(import.meta.dir, "check.ts")], { cwd: ROOT, stdout: "inherit", stderr: "inherit" }).exited) !== 0) {
  for (const [each, text] of before) await write(each, text)
  fail("検査が通らないため、元に戻した")
}
console.log(`${String(parlor["name"])} を ${file} から ${CLOSED} へ移した（${closed === undefined ? "閉店日は不明" : `${closed} 閉店`}、${said.checked} 確認）`)
if (issue !== undefined) console.log(`コミットのメッセージに: Closes #${issue}`)
