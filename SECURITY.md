# Security Policy

## Reporting a vulnerability

Please do not open a public issue for security problems. Use GitHub's **Report a vulnerability** button on the Security tab of this repository to file a private advisory. You should get a reply within a few days.

## Scope notes

- reelcap opens whatever URL it is given in a real Chromium instance and runs the steps it is given. Only point it at apps and sites you trust.
- The MCP server runs locally over stdio and does not open a network port. `reelcap sample` serves the sample app on `127.0.0.1` only.
- `REELCAP_NO_SANDBOX=1` disables the Chromium sandbox. Use it only inside containers or CI.
- Recordings can contain whatever was on the page, including data you typed. Review videos before you publish them.
