# Security Policy

## Supported versions

`main`/`master` is the supported line. Fixes land there and get published to npm as `rust-ui-conformance-lab`. Older versions get no patches.

## Reporting a vulnerability

Report privately through GitHub's [security advisory form](https://github.com/AkashPriyadarshii/rust-ui-conformance-lab/security/advisories/new) or email `akash.priyadarshi9100@gmail.com`. Do not open a public issue for a vulnerability.

Include what you did, what happened, and the smallest plan or URL that reproduces it. Expect an initial reply within a week.

## Scope

The runner reads plan files and drives a browser you point it at, so the realistic risk surface is:

- **Path traversal through plan paths.** `--pattern` and the CLI's plan resolution read from `corpus/`, the working directory, or an explicit path.
- **Untrusted plan content.** Current callers execute any page the plan names. Do not run plans from people you would not let choose a URL for you.
- **Browser automation against third-party sites.** Driving sites you do not own breaks their terms and can leak cookies from the profile Playwright reuses.

Out of scope: findings that require the victim to run a malicious plan they chose to run, and anything in the Rust fixtures' rendering, which is sample code.
