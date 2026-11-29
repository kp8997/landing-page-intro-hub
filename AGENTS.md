# AGENTS.md

Static personal landing page (`index.html`, `styles.css`, `script.js`), served by an `nginx:alpine` container and deployed to an Oracle Cloud VM by `.github/workflows/deploy.yml` on push to `master`.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on `kp8997/landing-page-intro-hub`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
