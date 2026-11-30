# p-lens-parlors

> **日本語版が原本です。** [README.ja.md](README.ja.md) is the original; this English text is a translation, and where the two differ the Japanese holds.

An open list of pachinko and pachislot parlors in Japan, kept for P-Lens
(Pレンズ) and anyone else who wants it, as JSON Lines under the
[Open Database License](LICENSE).

```text
data/parlors.jsonl     parlors with a position
data/unplaced.jsonl    parlors known from the 貯玉補償基金 or their operator, not yet placed on the map
data/rejections.jsonl  submissions turned down, for app.p-lens.jp to show
data/tiers.jsonl       each parlor's corners and their rates, for the parlors someone reported
data/closed.jsonl      parlors that have closed
data/merged.jsonl      ids no longer listed, and the parlor each is now listed as
```

Published as static files at parlors.p-lens.jp. app.p-lens.jp reads
`parlors.jsonl`, `unplaced.jsonl`, `rejections.jsonl` and `tiers.jsonl`; survey.p-lens.jp reads `parlors.jsonl`
and `unplaced.jsonl` and takes reports that end up here.

## Format

One parlor a line:

| field | | |
|---|---|---|
| `id` | always | given when a parlor is first listed and never changed: `osm:<type>/<id>` for one listed placed on an OpenStreetMap element, `cf:<hash>` for a member of the 貯玉補償基金 listed unplaced, `op:<chain>:<hash>` for one listed from its operator alone. A parlor placed later keeps its `cf:` or `op:` id |
| `name` | always | the operator's own name when known, else the name a first-hand report saw on site, else the name it is a member of the 貯玉補償基金 under, else OpenStreetMap's — but where the fund lists separate members at one address, or in halls beside each other, and their operator names them as one, each goes by the name it is a member under; no two parlors share one, widths, case, spaces and marks aside, so where two go by one name each is written with its place after it, as the fund writes some: `ネバーランド(八戸)` |
| `reading` | always | hiragana |
| `branchReading` | sometimes | the branch's reading as the operator writes it |
| `keywords` | sometimes | other names it is found by: those it had before, OpenStreetMap's, or the one it is a member of the 貯玉補償基金 under, where `name` is not it, or the one its operator gives several members together; for a parlor whose `readingSource` is `generated`, it may also hold a reading it had before, or how its Latin name is likely said (neither is a name of its own) |
| `fundName` | when it differs | the name it is a member of the 貯玉補償基金 under, where that is not `name`, widths, case, spaces and marks aside; for holding the list against the fund's. Several parlors may have one. Left out where it could not be told which member a parlor is |
| `prefecture` | always | one of the 47 |
| `address` | when known | after the prefecture |
| `addressSource` | with `address` | `operator` (its own site), `chodama` (the 貯玉補償基金's member list), `osm-tags` (the element's `addr:*`), or `osm-areas` (the OpenStreetMap administrative areas its position falls in) |
| `addressPrecision` | with `address` | `street` (down to the number), `town` (町丁目), or `municipality` (市区町村) |
| `lat`, `lon` | placed only | WGS84 |
| `positionedBy` | sometimes, placed only | the nickname the reporter of its position wrote to be published under, up to 12 characters; anyone may write any. Goes with the position: one placed elsewhere loses it, or has the new reporter's |
| `osm` | when placed | the OpenStreetMap element |
| `officialName`, `officialUrl` | when known | as the operator publishes them |
| `readingSource` | always | `official-branch`, `reported` (as a first-hand report gave it) or `generated` |
| `checked` | always | the day the facts were last checked, YYYY-MM-DD |
| `submissions` | later | survey.p-lens.jp submissions this parlor answers |

`rejections.jsonl`: `{"submission", "reason"?}`.

`closed.jsonl`: parlors that have closed. A parlor's line is moved here as the
list had it, with the fields below. It is in the list no longer, and neither
app.p-lens.jp nor survey.p-lens.jp reads it.

| Field | | |
|---|---|---|
| `closed` | where known | the day it closed (YYYY-MM-DD), written only by what says the day, such as its operator's notice |
| `checked` | always | the day its closing was checked |
| `submissions` | sometimes | the survey.p-lens.jp reports behind it |

A parlor listed twice, or a map's old element, is no closing: its line is
removed and does not go here. A closed parlor's `id` is never given to another.
A new parlor that opens under its name is written with its place after it: a P-Lens book may keep the closed one under that name.
Its lines in `tiers.jsonl` stay, as what held on their days.

`merged.jsonl`: `{"id", "into"}`. A parlor listed twice keeps one row; the `id`
of the other is here, with the `id` it is now listed under, so that what was
kept under the one can be told to be the other's. Only where the two are the
same parlor beyond doubt: a pair merged as likely the same is not here.
The line stays where that parlor closes.
app.p-lens.jp reads it; survey.p-lens.jp does not.

### Corners and their rates (`tiers.jsonl`)

Which corners a parlor has by rate, what each rents at and replays at, and the
balls or medals each kind of its special prizes takes, are kept in a file apart
from the list. One line is one parlor as checked on one
day, tied to the list by its `id` alone. Only parlors someone reported are in it, and most
are not.

```json
{"id":"osm:way/…","tiers":{"pachinko":{"4円":{"rental":250,"replay":{"paidOut":125,"deducted":133},"replayCap":25000,"prizes":{"大景品":1400,"小景品":140}},"1円":{"rental":1000}},"pachislot":{"20円":{"rental":50,"prizes":{"小景品":28}}}},"checked":"2026-10-11","submissions":["…"]}
```

| Field | | |
|---|---|---|
| `id` | always | The `id` of a parlor in `parlors.jsonl` or `unplaced.jsonl`. A parlor has a line for each day it was checked |
| `tiers` | always | Under `pachinko` and `pachislot`, the parlor's corners keyed by name — `4円`, `1円`, `20円`, `5円`, the rate the parlor advertises. As many corners as it has |
| `tiers.*.*.rental` | when known | The rental: balls or medals for ¥1,000 |
| `tiers.*.*.replay` | when known | The replay: `paidOut` (what it pays out) and `deducted` (what it takes off the savings), the same number where there is no fee |
| `tiers.*.*.replayCap` | when known | The most balls or medals a member may replay in a day, or `unlimited` where there is no cap |
| `tiers.*.*.share` | when known | Whether a member may share the balls or medals they hold with a companion, dividing them onto the companion's card (持玉共有, 持玉分割): `true` or `false` |
| `tiers.*.*.prizes` | when known | The special prizes: under each prize's name as the parlor calls it (`大景品`, `小景品`, …), the balls or medals one of it takes. The smallest prize is the least that can be exchanged |
| `checked` | always | The day the line's facts were checked (YYYY-MM-DD): that they held that day, not since when. A change posted before it comes is written with the day it begins, so the day may be up to half a year ahead |
| `submissions` | later | The reports at survey.p-lens.jp the line was made from |

Rates change. What is checked again is added as a line with its own `checked`,
and the line before is not rewritten. What a corner is now is the line with the
latest `checked` not after today among those that name the corner; earlier
lines are kept as what held on their day, and a line of a day still to come
is notice of what will hold then. A line names only the corners checked that day, so a
corner it leaves out was not looked at then, not closed.

A corner says only what is known of it. `{}` says no more than that the parlor
has a corner at that rate.

A parlor rents balls and medals, takes them back on a replay and gives special
prizes for them; it exchanges nothing for money. Here too a parlor's corner has
its `prizes` — each prize and the balls or medals it takes — and no yen. The
special prizes are bought by a broker (特殊景品交換所, the booth that buys
them) that is not the parlor; what a prize comes to there is the broker's
affair, and nothing of it is kept in this repository. What players saw
special prizes come to is set apart in a repository of its own,
[p-lens-brokers](https://github.com/p-lens-dev/p-lens-brokers).

The file is kept apart from the list **on purpose**. It includes a number
parlors do not state in public, so the file can be removed alone should
publishing it have to stop. Removing it does nothing to the list.
app.p-lens.jp reads the rental and the special prizes of its 4-yen pachinko and
20-yen pachislot corners, and fills them into a play's terms as a parlor is
chosen. Removing the file only stops the app filling them in.

## Where the data comes from

- **The parlors, their names and their addresses** come first from the member
  list the 一般社団法人貯玉補償基金 publishes at
  [chodama.or.jp](https://www.chodama.or.jp/hall/), read on 2026-10-06 and again on 2026-11-29 and 2026-11-30: the
  name a parlor is a member under and its address, both facts, and nothing
  else. The fund is where a parlor's savings are registered, so its list is
  the official word on which parlors keep them and under what name. Its wide
  characters are written at their usual width. The site's
  [terms of use](https://www.chodama.or.jp/kiyaku.php) as they stood that day
  are [archived](https://web.archive.org/web/20261006025228/https://www.chodama.or.jp/kiyaku.php).
- **Positions** come from [OpenStreetMap](https://www.openstreetmap.org/)
  (© OpenStreetMap contributors, ODbL): elements tagged as pachinko or gaming
  halls, judged still operating at compilation (2026-10-05). A member is
  placed on the element whose position falls in the town of its address and
  whose name agrees with its own, as written or as read, or is its name
  without the branch — and only when no other member nearby would do. A
  member no element answers is listed unplaced, with no position, until one
  is reported through survey.p-lens.jp.
- **Official names, pages and addresses** come from the store lists operators
  publish on their own websites, each linked in `officialUrl`. Where an
  operator names a parlor, that name is the parlor's `name`. But members the
  fund lists separately at one address, or in halls beside each other, each keep their own savings, so each
  is a parlor under the fund's name and address even where the operator
  names them as one, and the operator's name is kept in `keywords`; where
  the operator's parlor was placed on an OpenStreetMap element, each member
  is placed on that same element. Names and addresses are facts; nothing
  else is taken from those sites.
- **Only the fund's members are taken from these sources.** A parlor that an
  operator or OpenStreetMap names and the fund does not is not listed from
  them, since they do not say whether it keeps savings; those once listed
  that way, and members no longer on the fund's list, were removed on
  2026-11-30, which says nothing of whether they are open. Many parlors keep
  savings without the fund's guarantee, so one reported through
  survey.p-lens.jp is listed, a member or not. No two parlors share a name: a P-Lens book
  keeps a parlor's savings under its name, and two parlors under one name would
  be one account.
- **Prefectures** of parlors placed from OpenStreetMap were inferred from
  their position, and **readings** were generated with the place-name
  readings of [Geolonia 住所データ](https://github.com/geolonia/japanese-addresses)
  (CC BY 4.0), which also says where the town of an address is, and
  [Sudachi](https://github.com/WorksApplications/Sudachi) (SudachiDict,
  Apache-2.0). A generated reading may be wrong; corrections are welcome
  through survey.p-lens.jp.
- **Corners and their rates** come from reports taken at survey.p-lens.jp and
  nowhere else: what the reporter saw on the parlor's boards, or found in
  taking prizes there and to the broker. Nothing is taken from another site.
- **Reports** taken at survey.p-lens.jp are first-hand (seen on site or on the
  operator's own site), given under CC0 by their contributors, and reviewed
  before they are merged.

Nothing here is taken from parlor portals, map services such as Google Maps,
or any other database whose terms forbid it.

## Using it

Attribute as **"© P-Lens contributors, © OpenStreetMap contributors"** and
keep a database derived from this one under the ODbL.

## Checking it

```sh
bun install
bun run check
```

## How it is published

What is on `main` is what parlors.p-lens.jp serves. Cloudflare watches this
repository: each time `main` moves it runs `bun run check`, and publishes
`data/` if that passes. A list that fails the check is not published.

```text
Cloudflare's settings (Workers > connect this repository)
  build command     bun install && bun run check
  deploy command    bunx wrangler deploy
  build variable    BUN_VERSION=1.4.2
```

`BUN_VERSION` is the Bun that wrote `bun.lock`, or a newer one. The Bun
Cloudflare comes with may be too old to read `bun.lock`, and the build stops.

What goes where is in `wrangler.jsonc`, the headers sent with the files in
`data/_headers`, and what someone opening parlors.p-lens.jp is shown in
`data/index.html`. The list is read by pages on other sites, so any site may
read it. Each file is sent with its version in `ETag`, which other sites are
let read: app.p-lens.jp asks for the versions alone and reads a file only when
its version has moved.

## Taking a report in

A report sent at survey.p-lens.jp becomes an issue here, labelled `survey`,
`parlor` and one of `add`, `locate`, `gone`, `amend`. The issue holds a table
to review and the record as GeoJSON.

1. Read the issue, and check its source and what it says.
2. Edit `data/parlors.jsonl` or `data/unplaced.jsonl`. A parlor whose position
   is now known moves from `unplaced.jsonl` to `parlors.jsonl`. A parlor's
   corners and their rates go into `data/tiers.jsonl` as a new line, its
   `checked` the day the report says they were seen, the lines before left as
   they are — the corner 4円パチンコ as `pachinko`'s `4円`, 20円スロット as
   `pachislot`'s `20円`, 貸玉数 or 貸メダル数 as `rental`, the replay's two
   counts as `replay`'s `paidOut` and `deducted`, 再プレイ上限 as `replayCap`, 上限なし as `"unlimited"`, 持玉共有（分割） as `share`, できる `true` and できない `false` — and of its special prizes,
   each prize's name and the count it takes into that corner's `prizes`. What
   was received for a prize at the broker is not in the issue: survey.p-lens.jp
   takes that part out and sets it down in
   [p-lens-brokers](https://github.com/p-lens-dev/p-lens-brokers) as an
   observation.
3. A report that a parlor is gone (`gone`): once it is known to have closed, move
   it with `bun tools/close.ts --issue <number>` (the day
   it closed is the report's where it says one; `--closed YYYY-MM-DD` says another), or `--id` where no report said so; one that was never there has
   its line removed
4. `bun run check`
5. Commit with `Closes #number` in the message, and get it onto `main`.

Once on `main`, publishing and closing the issue are automatic.
survey.p-lens.jp and app.p-lens.jp read the list each time they are opened, so
neither needs deploying again.

A position report that only adds to the list is taken in without waiting
for a person (`.github/workflows/intake.yml` runs `tools/intake.ts`): a
position for a parlor that has none, or one within 30 m of where a parlor is
placed. A contributor's later report is taken as correcting their earlier
one, which goes into `rejections.jsonl`.

A correction of a parlor's corners and special prizes, and of nothing else,
is taken into `tiers.jsonl` without waiting too: as a new line where the
parlor has none for the day it was checked, or put over that day's line
corner by corner and field by field, the report added to its `submissions`
(one line a parlor a day, as ever). A wrong or made-up report goes in as it
is, and the next right one puts it right.

A report that would move a placed parlor, reports more than 30 m apart, a
correction of anything besides the corners, and every other report are
labelled `needs-review` with the reason in a comment, and taken in by hand as
above. Taking the label off and running the workflow by hand
tries the issue again.
