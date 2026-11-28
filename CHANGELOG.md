# Changelog

## Unreleased

Record subsequent changes here before the next release.

## 0.1.3 — 2026-11-28

- Give native visual detection at accepted corner origins priority over hearing/tremorsense fallback silhouettes.
- Clear the target detection filter only after an enabled native basicSight or lightPerception test succeeds; preserve native rejection and special-sense behavior otherwise.
- Support v13 array and v14 record detection-mode configurations and their visibility-test helper signatures.
- Add 10 detection-priority regression checks, for 23 passing automated tests. The user's reported scene still needs live verification after updating.

## 0.1.2 — 2026-11-28

- Add the Foundry 13.351 / PF2e 7.12.2 target while retaining Foundry 14.370 / PF2e 8.7.1.
- Use generation-specific collision configuration: v13 does not require v14's core level or segment-bound options.
- Widen manifest compatibility so the module is available in PF2e 7.12.2 worlds.
- Add v13 source, wall-check and setup tests; all 13 automated checks pass. Live rendering and fog verification remain outstanding.

## 0.1.1 — 2026-11-28

- Prepare the first public experimental release with a Foundry installation manifest and versioned ZIP download.
- Add a repeatable packaging command and public installation instructions.
- Module runtime is unchanged from 0.1.0; live Foundry/PF2e testing remains outstanding.

## 0.1.0 — 2026-11-28

- Initial experimental module for Foundry VTT 14.370 and PF2e 8.7.1.
- Combine center vision with four inset, wall-checked corner origins.
- Add an independent client checkbox for each player account.
- Include automated checks and a live acceptance-test guide.
