# Version control

This module is a standalone Git repository on the `main` branch. The surrounding Starfinder builds folder and its unrelated files are outside this repository.

The GitHub destination is [AlexSerbul/KarsesWonderousModule](https://github.com/AlexSerbul/KarsesWonderousModule), requested as a **private** repository. It is configured as the `origin` remote, with local `main` tracking `origin/main` after the initial push. The local module ID remains `multi-point-token-vision`.

## Future work with Codex

Open this module folder as the project when working on it. Ask for the change you want; repository instructions tell Codex to run the checks, update relevant documentation, and make a local commit when the work is complete. Local commits save history on this computer. Pushing uploads those commits to GitHub; ask for a push when you want the remote copy updated.

An initial `v0.1.0` tag marks the first version-control snapshot. It does not indicate completed live Foundry testing. The original downloadable ZIP remains outside this source repository. Generated archives are ignored so Git tracks editable source rather than duplicate binaries.

## Checks

Requires Node.js 22 or newer. No packages need to be installed.

```powershell
npm run check
npm test
```

GitHub runs these checks on pushes and pull requests once the repository is uploaded. They are automated stub tests, not live Foundry acceptance tests.

## View history and changes

Run these commands from the module folder:

```powershell
git status
git log --oneline --decorate
git diff
```

For collaborative work, make changes on a branch and review them in a pull request. Avoid force-pushing or rewriting published history. Use a new corrective commit to undo a published change.

## Future releases

1. Complete the live acceptance tests in README.md and record results honestly.
2. Update both module.json and package.json to the new version.
3. Update CHANGELOG.md, then run the checks.
4. Commit and create a version tag such as `v0.1.1`.
5. Push the commit/tag when authorized, then create a GitHub release with an installable ZIP.

Hosted Foundry manifest and download URLs can be added once the GitHub owner, repository and release policy are established. The current package remains a manual installation.
