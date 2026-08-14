# Balance constants

Every tunable number lives in `src/core/balance.js` and nowhere else, so tuning
is a data edit rather than a search through rules code.

**These starting values are guesses.** Expect to change most of them once the
game is playable. The point of the table is that changing them is one file.

---

## Units — Phase 3

| Constant | Start | Notes |
| --- | --- | --- |
| `UNIT_COST` | 10 | Same at every tier; tiers come from merging, not buying |
| `UNIT_STRENGTH` | 1, 2, 3, 4 | Also the tile's defence contribution |
| `MAX_TIER` | 4 | Derived from `UNIT_STRENGTH.length` — do not set by hand |
| `MOVE_RANGE` | 4 | Tiles per turn |
| `START_TREASURY` | 25 | Phase 3 only; removed once income exists |

## Economy — Phase 4

| Constant | Start | Notes |
| --- | --- | --- |
| `INCOME_PER_TILE` | 1 | Income scales with territory, so a lead compounds |
| `UNIT_UPKEEP` | 2, 6, 18, 54 | Tripling makes large armies genuinely risky |

## Buildings and terrain — Phase 5

| Constant | Start | Notes |
| --- | --- | --- |
| `TOWER_COST` | 15 | No upkeep, cannot move |
| `TOWER_STRENGTH` | 2 | Contributes to defence exactly as a unit would |
| `FARM_COST_BASE` | 12 | First farm in a province |
| `FARM_COST_STEP` | 2 | Added per farm already in that province |
| `FARM_INCOME` | 4 | Flat addition to province income |
| `TREE_SPREAD_CHANCE` | 0.25 | Per tree per turn — the most sensitive number here |
| `GRAVE_TO_TREE_TURNS` | 1 | Turns before a grave becomes a tree |

## AI — Phase 6

Evaluation weights are grouped in one `AI_WEIGHTS` object so a test can assert
that every term the evaluator scores has a weight.

| Constant | Start | Notes |
| --- | --- | --- |
| `AI_WEIGHTS.tiles` | 1.0 | Territory held |
| `AI_WEIGHTS.income` | 2.0 | Net income per turn |
| `AI_WEIGHTS.army` | 1.5 | Total unit strength |
| `AI_WEIGHTS.capital` | 3.0 | Capital safety |
| `AI_WEIGHTS.threat` | 2.0 | Own tiles the enemy can take next turn |
| `AI_TIME_CAP_MS` | 1000 | A turn must never feel like a hang |

---

## Tuning notes

**The target is a ten to fifteen minute game** (pillar 4). Two ratios control
it:

- `UNIT_COST` against `INCOME_PER_TILE × typical province size` decides how
  often a player can afford to act. Too high and turns are empty.
- `UNIT_UPKEEP` growth against income decides how large an army can be
  sustained, and therefore how fast a front line can advance.

**Symptoms and likely causes:**

| Symptom | Look at |
| --- | --- |
| Games drag past 20 minutes | Income too low, or upkeep too punishing to mass units |
| Games end by turn six | Income too steep — the leader snowballs |
| Players never build farms | `FARM_COST_BASE` too high relative to `UNIT_COST` |
| Towers never built | `TOWER_STRENGTH` too low to change what the enemy can take |
| The map turns to scrub | `TREE_SPREAD_CHANCE` too high |
| Trees are ignored | `TREE_SPREAD_CHANCE` too low, or income suppression too weak |

**AI versus AI is the cheapest balance test.** Once Phase 6 exists, running a
hundred automated games and looking at length and win rate costs nothing and
finds imbalance far faster than playing by hand.
