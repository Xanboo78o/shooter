# ART — you make these, the game does the rest

Drop your SVG into `assets/` with the **same filename**. Any size, any viewBox — the game
scales it. Then press **T** in the game to reload the art without losing your match.

## Rules

1. **Everything that points somewhere is drawn FACING RIGHT.** The game rotates it.
2. **Centre the thing in its viewBox** — the game draws from the middle.
3. **Your style:** flat fill + a stroke that's a darker shade of that fill. No black outlines.
   (Straight off your Scratch art: `fill="#ff4343" stroke="#e01c1c"`.)
4. Transparent background. If your export has the checkerboard painted in, flood-fill it out —
   don't global-replace, it'll eat the real colours.
5. `player.svg` gets **tinted a different colour per player**, so draw it fairly plain —
   whatever you draw in grey/white takes the tint best.

## The list

| file | what it is | drawn at | notes |
|---|---|---|---|
| `player.svg` | **everybody** — you and every other human | 46×46 | faces right. gets colour-tinted per player |
| `enemy-grunt.svg` | bot. SMG, comes at you, medium range | 44×44 | faces right |
| `enemy-rusher.svg` | bot. shotgun, gets in your face | 46×46 | faces right — should look *pointy/fast* |
| `enemy-tank.svg` | bot. sniper, hangs back, hits hard | 60×60 | faces right, big and slow-looking |
| `bullet.svg` | every bullet in the game | 22×11 | faces right, long not round |
| `crate.svg` | cover. blocks bullets and bodies | 48×48 | |
| `floor-tile.svg` | tiles the whole map | 64×64 | must tile seamlessly |
| `pickup-health.svg` | +35 hp | 28×28 | |
| `muzzle.svg` | flash at the gun when anyone fires | 34×34 | faces right |
| `gun-pistol.svg` | what you start with. never runs out | 34×22 | faces right |
| `gun-smg.svg` | fast, weak, 140 shots | 38×22 | faces right |
| `gun-shotgun.svg` | 7 pellets, close range, 28 shots | 42×22 | faces right |
| `gun-sniper.svg` | 62 damage, slow, 14 shots | 46×22 | faces right |

**Not used right now** (safe to ignore or delete): `boss.svg`, `enemy-bullet.svg`,
`pickup-power.svg`. They're left in from the first version.

Everything in `assets/` is placeholder. Kill all of it.

## How to play

**Menu:** CREATE A ROOM (you host, friends type your 4-letter code) · JOIN A ROOM ·
SURVIVAL (offline, endless waves).

**Modes:** DEATHMATCH — respawn, first to 15 kills. BATTLE ROYALE — one life, the ring
closes, last one standing.

**Controls:** WASD move · mouse aim · hold to fire · **SPACE dash** (invincible through it) ·
R run it back (host) · **T reload art**.
Touch: drag the left half to move, hold the right half to aim + fire.

## Under the hood

`js/maps.js` is the level editor — every crate, gun and spawn is a hand-typed coordinate.
Move a number, move the cover.

Netcode is Supabase Realtime (same project as BIG PROBLEM). You own your own position and
your own shots; the host owns the bots and the ring. `window.SH` is the debug handle.
