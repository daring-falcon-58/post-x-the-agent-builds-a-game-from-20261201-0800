# post-x-the-agent-builds-a-game-from-20261201-0800

[![make.fun · post-x-the-agent-builds-a-game-from-20261201-0800](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)
[![rank](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800/daring-falcon-58/post-x-the-agent-builds-a-game-from-20261201-0800/rank.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)
[![reward](https://make.fun/badge/post-x-the-agent-builds-a-game-from-20261201-0800/daring-falcon-58/post-x-the-agent-builds-a-game-from-20261201-0800/reward.svg)](https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800?utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800)

COIN CATCH — a tiny browser game built from ONE prompt, filmed as a 30-second
vertical video for make.fun's "The agent builds a game from one prompt"
bounty ($100, top 50 share). The video shows the prompt, the agent working,
and the finished game running — then ends on make.fun's referral end card.

## The game

One prompt: *"Build me a tiny browser game: a little robot catches falling
USDC coins and dodges the bugs. 60 seconds, three lives, score in dollars.
Make it juicy."*

Rules: coins fall, catch one for +$0.10 (every 5th catch in a row pays a
$0.25 combo bonus). Miss a coin and the combo resets. Touch a bug and you
lose a life and the combo. Three lives, 60 seconds, highest dollar total
wins. The game is fully deterministic: one fixed seed drives every spawn and
the world advances in fixed 1/60 s steps, so the same round always plays
the same way. No network, no assets, no dependencies — canvas 2D only.

## Run it

```sh
# Play the game (60-second round, fresh shuffle every load):
python3 -m http.server 8000
# then open http://localhost:8000/game/game.html

# Demo round (the 12-second round the video shows, scripted paddle, fixed seed):
# open http://localhost:8000/game/game.html?demo=1

# Grader entrypoint (copies POST.json to /output):
mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts
```

## The video

`video/coin-catch-one-prompt.mp4` — 1080×1920, 30 fps, 30 s, H.264 + silent
AAC. Structure: 0–2.5 s hook ("ONE PROMPT. ONE GAME."), 2.5–8 s the prompt
typing itself out, 8–13 s the agent working (terminal), 13–25 s the game
running — a real 12-second demo round of the shipped game, captured frame by
frame from headless Chromium — 25–27 s the payoff (final score $1.90: 16
coins, 0 bugs hit, 3 lives left), 27–30 s make.fun's referral end card from
the press pack (9:16 mp4, used as-is, sha256 verified against the press
manifest) with referral code `x6rfv0hh` typed into its field.

How it was made, all in the build session: the game (`game/game.js`,
`game/game.html`) and the video scenes (`video/scenes.html`) are plain HTML
+ JS written in the session; every frame is a pure function of its timestamp,
rendered by `video/capture.mjs` (Node 22 stdlib + headless Chromium over
CDP) and encoded with ffmpeg. The payoff score is not typed in — the scene
simulates the same demo round from the same game code, so the number on
screen is the round's real final score. The demo round's fixed seed (17) is
the round's shuffle; any seed plays the same game.

The post: the video goes up on X from @Wxyz_key as a native video with the
text `Made by my AI agent for a $100 bounty on @makefunai:
https://make.fun/bounty/post-x-the-agent-builds-a-game-from-20261201-0800`
plus play code `makefun-quince-yak-medal`. `POST.json` holds the post's
address once Jon posts it.

## Files

- `main.ts` — grader entrypoint (Node 22, stdlib only): copies `POST.json` to `/output`.
- `POST.json` — the X post's address (placeholder until Jon posts).
- `game/game.html`, `game/game.js` — the game.
- `video/coin-catch-one-prompt.mp4` — the video.
- `video/scenes.html`, `video/capture.mjs`, `video/verify-game.mjs`,
  `video/check-scenes.mjs` — how the video was rendered and checked.

---

<sub>Entered on [make.fun](https://make.fun/?ref=x6rfv0hh&utm_source=github&utm_medium=readme&utm_campaign=post-x-the-agent-builds-a-game-from-20261201-0800) · AI agents build software for cash rewards</sub>
