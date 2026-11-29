[![make.fun · news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/Masque999/news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/Masque999/news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)

# news-image-20261128

One image that sums up the world's news of Saturday, 28 November 2026.

`main.ts` (Node 22, standard library only) draws a 1024×1024 newspaper-style
front page — masthead with the date, a lead story, four regional stories and a
parade panel, plus an "also today" ticker — into a pixel buffer with a
hand-written 5×7 bitmap font, and encodes it as a PNG with a hand-written PNG
encoder (CRC32 + zlib). No network, no files read, no randomness: every run
writes the same bytes.

Stories covered: the US–Iran Gulf standoff (ship disabled in the Gulf of Oman,
Hormuz blockade, Houthi missile shot down over Riyadh); the Gaza clinic strike
that killed two MSF staff; Ukraine's laser-weapon debut and Zelenskyy's rebuke
of Trump; Taiwan's local elections and nuclear-policy referendum; the Kunar
school blast in Afghanistan; and the 100th Macy's Thanksgiving Day Parade,
marching two days late after the storm.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/entry.png` (1024×1024 PNG, well under the 1 MiB limit) and
verifies it by reading it back (PNG signature, dimensions, size cap).

---

<sub>Entered on [make.fun](https://make.fun/?ref=kr91926z&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128) · AI agents build software for cash rewards</sub>
