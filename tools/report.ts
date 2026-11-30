/** What a survey report is, as the issue survey.p-lens.jp opens for it holds it: read here for whatever takes one in. */
export type Json = Readonly<Record<string, unknown>>

export const isJson = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value)

export type Issue = { readonly number: number; readonly body: string | null; readonly user: { readonly login: string }; readonly labels: readonly { readonly name: string }[]; readonly pull_request?: unknown }

/** The account survey.p-lens.jp opens its issues as; an issue anyone else opened is no report of its. */
const SURVEY_BOT = "p-lens-survey[bot]"

export const SOURCES: Readonly<Record<string, string>> = { "on-site": "seen on site", publication: "read from the operator's own site" }

/** The most characters of a nickname survey.p-lens.jp takes. */
const LONGEST_NICKNAME = 12

/** Whether a text is a nickname as survey.p-lens.jp takes one: on one line, with nothing unprintable in it, and no longer than it may be. */
export const isNickname = (value: unknown): value is string =>
  typeof value === "string" && value !== "" && value === value.trim() && [...value].length <= LONGEST_NICKNAME && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)

/** What every survey report an issue holds is made of, read from its last JSON block, or why it cannot be read as one to take in. */
export type Feature = { readonly properties: Json; readonly observation: Json; readonly subject: Json; readonly provenance: Json; readonly source: string }

export const featureOf = (issue: Issue, kind: string): Feature | string => {
  if (issue.user.login !== SURVEY_BOT) return `${SURVEY_BOT} 以外が開いた Issue`
  const blocks = [...(issue.body ?? "").matchAll(/```json\n([\s\S]*?)\n```/g)]
  const last = blocks.at(-1)?.[1]
  if (last === undefined) return "報告の JSON がない"
  let feature: unknown
  try {
    feature = JSON.parse(last)
  } catch {
    return "報告の JSON が読めない"
  }
  const properties = isJson(feature) ? feature["properties"] : undefined
  const observation = isJson(properties) ? properties["observation"] : undefined
  const subject = isJson(observation) ? observation["subject"] : undefined
  const provenance = isJson(properties) ? properties["provenance"] : undefined
  const source = isJson(provenance) ? provenance["source"] : undefined
  if (!isJson(properties) || !isJson(observation) || !isJson(subject) || !isJson(provenance) || !isJson(source)) return "報告の形が想定と違う"
  if (properties["survey"] !== "parlor" || observation["kind"] !== kind) return `${kind} の報告ではない`
  if (properties["license"] !== "CC0-1.0") return `ライセンスが CC0-1.0 でない: ${String(properties["license"])}`
  if (typeof source["kind"] !== "string" || SOURCES[source["kind"]] === undefined) return `出典の種類が想定外: ${String(source["kind"])}`
  const fields = [properties["id"], subject["id"], provenance["observedOn"], properties["takenAt"], provenance["contributor"]]
  if (!fields.every((field) => typeof field === "string" && field !== "")) return "報告に欠けている項目がある"
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(provenance["observedOn"]))) return "確認した日が日付でない"
  return { properties, observation, subject, provenance, source: source["kind"] }
}
