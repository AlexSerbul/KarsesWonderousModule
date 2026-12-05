# Working on this module

- This repository contains KarsesPF2eStealth&Cover (formerly Karses Wonderful Module / Multi-Point Token Vision). Do not add unrelated files from the parent folder.
- All module controls are GM-only world settings. Do not reintroduce per-player/client overrides. Keep the visible-point cover mapping configurable.
- Preserve the existing multi-point-token-vision module ID and directory so upgrades, world activation, settings and message flags remain connected.
- Use Git for future changes. Inspect status before editing and preserve existing user changes.
- Run `npm run check` and `npm test` after code changes.
- Keep module.json and package.json versions in sync when releasing.
- Record user-visible changes in CHANGELOG.md and update README.md when behavior or installation changes.
- Do not claim live Foundry/PF2e verification based on stub tests. Document what was actually tested.
- Preserve the native center source, native detection, and native fog pipeline. Reject unchecked corner origins.
- Never commit credentials, Foundry proprietary files, world data, or generated ZIP archives.
- Before adding an action or helper, check whether native PF2e or an existing module service already provides it. Extend the shared service instead of creating a parallel detection, propagation, roll or state pipeline. Point out redundant requested controls and recommend a simpler design. Keep feature areas behind small adapters for eventual extraction into separate modules.
- The user requested version control going forward: make a local commit for completed module changes after checks pass, and report it. Preserve unrelated work and do not rewrite existing history. The user authorizes pushing and releasing completed updates by default unless they explicitly ask to hold a change. Keep explicitly held work out of releases. Do not change repository visibility without authorization.

- Before changing detection outcomes, read the current PF2e action/condition text and relevant Paizo errata. Use RULES.md as the checked baseline; preserve explicitly requested table/geometry options and label them as such. Never promote a normal Seek success from Undetected directly to Observed merely because vision was used.

- General spell/feat automation belongs in the companion KarsesPF2eAutomations repository. Reuse the versioned automationBridge API; do not reinstall duplicate spell or fear handlers here. Historical mirror-integration test fixtures are not runtime code.
