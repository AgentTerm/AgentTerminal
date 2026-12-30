# Contributing to AgentTerm

Run the [local build and tests](README.md#development) on macOS before submitting a pull request. Keep changes focused, describe the behavior you changed and include a regression test for fixes. For UI changes, describe what you verified in the native app in addition to the JavaScript tests.

- Use temporary directories for Git tests and isolated CLI substitutes for agent tests. Avoid real account activity and paid requests.
- Keep terminal data and project contents local. Use synthetic data in bug reports. Remove credentials, private paths and terminal history from logs and screenshots.
- Report sensitive vulnerabilities privately to the maintainer before sharing reproduction steps publicly.
- Preserve third-party notices. Include upstream source, version and license when changing bundled assets.
