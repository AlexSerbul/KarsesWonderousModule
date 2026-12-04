# Dragon Patron Form

Homebrew adaptation of Dragon Form, using Nature Incarnate as the 10th-rank benchmark. The source spell is unchanged in PF2e. This module imports separate world items only when the GM chooses **Configure Settings → Karses Wonderful Module → Custom spell content → Import Dragon Patron Form**.

The spell and its three effects appear in **Items → Karses Custom Content**, along with its linked Dragon Breath action. Add the spell to the character's spellcasting entry and use the effect matching the cast rank: 6th for ranks 6–7, 8th for ranks 8–9, or 10th. The native PF2e form picker, BattleForm rules, senses, strikes, resistances and granted breath action handle the transformation. The importer preserves renamed/edited items and does not overwrite the original Dragon Form or any actor.

## Scaling

| Statistic | Rank 6 | Rank 8 | Rank 10 |
|---|---:|---:|---:|
| Size / space | Large / 10 ft | Huge / 15 ft | Gargantuan / 20 ft |
| AC | 18 + level | 21 + level | 25 + level |
| Temporary HP | 10 | 15 | 30 |
| Attack modifier | +22 | +28 | +34 |
| Damage modifier | +6 | +12 | +18 |
| Athletics | +23 | +28 | +36 |
| Land Speed | 40 ft | 40 ft | 40 ft |
| Fly Speed | 100 ft | 120 ft | 140 ft |
| Jaws/claw reach | 5 ft | 10 ft | 15 ft |
| Tail reach | 10 ft | 15 ft | 20 ft |
| Breath | 10d6 | 14d6 | 18d6 |

The fly bonus is one status modifier: +20 at rank 8 or +40 at rank 10, on top of the 100-foot base. They do not stack with one another. Breath retains a 30-foot cone, two-action cost, basic save against the caster's spell DC and 1d4-round recharge. Resistance and special movement rates remain unchanged. The original spell traditions remain available; only the available dragon forms are restricted.

## Occult forms only

| Form | Additional movement | Breath damage | Basic save |
|---|---|---|---|
| Conspirator | Climb 40 ft | Poison | Fortitude |
| Despair | — | Sonic | Will |
| Mocking | — | Bludgeoning | Reflex |
| Omen | — | Mental | Will |
| Sage | — | Mental | Will |
| Sovereign | — | Mental | Will |
| Umbral | — | Void | Reflex |
| Vizier | Swim 60 ft | Fire | Reflex |
| Whisper | — | Mental | Will |

Access to a form still follows GM availability; listing it does not grant access to every uncommon dragon automatically. No non-occult forms appear in the spell's table or the form picker's choices.

## Balance reasoning

The new rank matches Nature Incarnate's AC, attack modifier, Athletics and temporary HP. Damage follows Dragon Form's existing +6 modifier per two ranks; breath follows its +4d6 progression. At rank 10, jaws average 38 damage (2d12+2d6+18), claws and tail 34.5 (3d10+18). Nature Incarnate's kaiju jaws average 43 (6d10+10), with 30-foot reach; its agile claws average 35 (6d8+8). This dragon has shorter reach and weaker primary Strikes, while retaining flight and a recharging breath. It does not gain kaiju Trample, immobilization immunity, general physical resistance or the green man's aura. This is a reasoned homebrew budget, not a guarantee from playtesting.

## Sources and licensing

- Dragon Form and Nature Incarnate, Pathfinder Player Core; dragon options as represented in the official community-maintained [PF2e Foundry system](https://github.com/foundryvtt/pf2e), source snapshot `397f125`.
- Native spell, action and effect data are adapted under their existing ORC/Apache notices, included in **ORC-NOTICE.md** and **PF2E-LICENSE.txt**. Icons reference the user's existing Foundry installation; artwork is not redistributed.
- The new name, occult-only presentation and 10th-rank expansion are module homebrew, not an official Paizo spell.

Automated checks validate rank data, nine-form restriction, link rewriting, import permissions, repeat imports and partial-import repair. Live PF2e character-sheet automation and balance playtesting remain separate.

## Existing token-changing feats

All three ranked effects also enable the native `self:effect:dragon-form` roll option. Existing TokenImage rules predicated on that option (including your exported Dragon Form token feat) therefore activate with Dragon Patron Form, without modifying the feat, copying its private image path or applying a second battle form. Removing the form effect removes this compatibility option through native actor preparation.
