# Release process

<!-- release: 3.1.0 -->

## 1. Prepare

```bash
git status --short
git tag --sort=-creatordate | head -3
pnpm install --frozen-lockfile
pnpm check
```

Then bump and generate the changelog:

```bash
pnpm exec changelogen          # preview; writes nothing
pnpm changelog --minor         # or --patch / --major
```

`pnpm changelog` runs `changelogen --bump`. It updates `package.json` and
prepends an entry to `CHANGELOG.md` from Conventional Commits and
[`changelog.config.json`](../changelog.config.json). It does **not** commit, tag,
push, publish, or create a GitHub release.

WXT derives `manifest.version` from `package.json`. Do not edit the built
manifest by hand. The version must be four dot-separated integers or fewer and
strictly greater than the published one.

## 2. Documentation

Update the affected surfaces before building:

| Change                                   | Update                                     |
| ---------------------------------------- | ------------------------------------------ |
| Capture, storage, messaging, permissions | [`architecture.md`](architecture.md) first |
| Data handling, retention, contact        | [`privacy.md`](privacy.md)                 |
| Feature set, install steps               | [`../README.md`](../README.md)             |
| Listing copy, assets, permission answers | [`../store/README.md`](../store/README.md) |

Then bump the `<!-- release: X.Y.Z -->` marker in `docs/architecture.md`, this
file, and `store/README.md`. `pnpm test` enforces all three plus a matching
changelog entry.

## 3. Store assets

Store images are composed from the screenshots in `docs/screenshots/` so they
always show the real UI:

```bash
CHROME_BIN="/path/to/chrome" pnpm store:assets
```

The composer renders `scripts/store/frames/*.html` in Chrome for Testing and
writes exact-size, alpha-free PNGs to `store/assets/`:

| File                        | Size     |
| --------------------------- | -------- |
| `screenshot-1-messages.png` | 1280×800 |
| `screenshot-2-payload.png`  | 1280×800 |
| `screenshot-3-popup.png`    | 1280×800 |
| `small-promo-440x280.png`   | 440×280  |
| `marquee-1400x560.png`      | 1400×560 |
| `store-icon-128.png`        | 128×128  |

Do not hand-edit the PNGs. If the panel or popup changed, refresh
`docs/screenshots/` first (the e2e harness and the ad-hoc CDP captures are the
source), then rerun the composer.

## 4. Build and verify

```bash
pnpm build
cat .output/chrome-mv3/manifest.json   # permissions, content scripts, version
pnpm test:e2e                          # real browser, needs CHROME_BIN
pnpm zip                               # .output/postmessage-catcher-<version>-chrome.zip
```

The zip must contain `manifest.json` at its root. Load `.output/chrome-mv3`
unpacked and run the manual smoke test in
[`AGENTS.md`](../AGENTS.md#verification).

## 5. Commit, tag, release

Only after the user confirms publication:

```bash
git add -A
git commit -m "chore(release): vX.Y.Z"
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin main --follow-tags
```

A `v*` tag triggers [`.github/workflows/release.yml`](../.github/workflows/release.yml):
it checks the tag against `package.json`, runs `pnpm check`, builds the zip,
extracts the matching CHANGELOG section as release notes, and creates a GitHub
Release with the zip attached. Verify the workflow and the attachment.

**Push `main` before the tag.** GitHub only triggers tag-push workflows when the
workflow file already exists on the default branch. If you push `main` and the
tag together and the workflow is new, the tag run is silently skipped; delete and
re-push the tag after `main` lands.

## 6. Chrome Web Store

Package upload and review submission use
[`cws-release`](https://github.com/XCreativeStudio/cws-release), a
zero-dependency CLI over the Chrome Web Store **API v2** (service-account auth).
The API cannot create an item or edit the listing, so the first submission and
every listing change stay manual in the
[developer dashboard](https://chrome.google.com/webstore/devconsole).

### One-time setup

Everything here is done once per publisher account. Three pieces of state have to
agree: the Google Cloud key, the dashboard's service-account entry, and the local
`.cws.json`. A mismatch fails with `PUBLISHER_FORBIDDEN` (HTTP 403) even when the
key itself is valid.

**1. Enable the API** in the Google Cloud project:

<https://console.cloud.google.com/apis/library/chromewebstore.googleapis.com>

Click **Enable**. A valid token with this API disabled is rejected at the call,
not at authentication, so `cws check` would report a permission error.

**2. Create a service account** with no IAM roles:

<https://console.cloud.google.com/iam-admin/serviceaccounts/create>

Name it `cws-release`, then **Create and continue** → **Continue** → **Done**.
Grant it no role: it is authorized by the dashboard entry below, not by IAM.

**3. Download a JSON key.** Open the account → **Keys** → **Add key** →
**Create new key** → **JSON**. Move it out of `~/Downloads` and lock it down:

```bash
mkdir -p ~/.config/cws
mv ~/Downloads/<project>-<hex>.json ~/.config/cws/service-account.json
chmod 700 ~/.config/cws
chmod 600 ~/.config/cws/service-account.json
```

**4. Authorize the service account in the dashboard.** This is the step that
actually grants store access; skipping it produces `PUBLISHER_FORBIDDEN` on
every item, real or invented.

Open <https://chrome.google.com/webstore/devconsole> and click **Settings** in
the sidebar. The Service account widget lives in the **Management** section (not
under the **Account → Profile** group, which holds the publisher display name,
contact email, trader declaration and address). Paste the service-account email
and save; it appears in the table as `cws-release@<project>.iam.gserviceaccount.com`
with today's join date. One publisher accepts one service account, and the
publisher account needs 2-step verification.

**5. Read the two identifiers and fill them in.**

- **Publisher ID** — on the **Settings** page under **Profile**, in the Account
  group. It is also the middle segment of that page's URL:
  `/webstore/devconsole/<publisherId>/settings`.
- **Item ID** — the 32-character extension id, from the item's URL in the
  dashboard or `chrome://extensions`.

The IDs are per-publisher; never copy another project's values.

Create the local config from the committed template:

```bash
cp .cws.example.json .cws.json
```

`.cws.json` is git-ignored. The publisher id is not a credential — without a key
it authorizes nothing — but it is a stable identifier for the publisher account,
and a committed one would tie this repository to the account behind it and
mislead anyone who forks the project and runs the script with it. Keep the real
values local; the template stays in the repository. `CWS_PUBLISHER_ID` and
`CWS_ITEM_ID` override the file when the IDs must stay in the environment.

If a value is wrong, the API answers 403 for every resource, so run
`pnpm cws:check` before suspecting the build.

**6. Export the key path** in the shell that runs the release commands:

```bash
export CWS_SERVICE_ACCOUNT_FILE="$HOME/.config/cws/service-account.json"
```

`CWS_ACCESS_TOKEN` (from `gcloud auth print-access-token --scopes=…/chromewebstore`)
works for a one-off run without a key and expires in about an hour.

#### Key handling

The service-account key is a long-lived credential for every item under the
publisher. Treat it accordingly:

- It lives outside the repository (`~/.config/cws/`), never in `.cws.json`,
  never in a commit, never pasted into an issue or a chat with an agent.
  `.gitignore` covers `service-account*.json` as a backstop, not as the plan.
- Directory `700`, file `600`. Move it out of `~/Downloads` immediately after
  Google downloads it; browser download folders are indexed by other tools.
- The CLI reads it from `CWS_SERVICE_ACCOUNT_FILE`; do not inline the JSON into
  a shell history entry.
- Revoke and reissue from the dashboard if it is ever exposed: delete the key in
  Google Cloud (**Keys → delete**), then create a new one. The dashboard
  service-account entry keys off the email, which does not change.
- `cws` never prints the key. Do not add `set -x` or `--verbose` to a script that
  exports it.

### Per release

```bash
pnpm cws:check      # proves the key works and prints the live item state
pnpm cws:status     # published / submitted revision state
pnpm cws:release    # upload .output/*-chrome.zip -> submit for review -> status
```

`pnpm cws:release` runs only after section 5 has produced and verified
`.output/postmessage-catcher-X.Y.Z-chrome.zip`; it does not build. Run it after
the tag, so the uploaded zip and the GitHub Release asset come from the same
build. `.cws.json` points at the `.output/*-chrome.zip` glob, and the CLI refuses
an ambiguous match (`INVALID_PACKAGE`), so `rm -f .output/*-chrome.zip` before
`pnpm zip`, or pass the exact file: `pnpm cws release .output/postmessage-catcher-X.Y.Z-chrome.zip`.

Every script passes `--json`. Success is a JSON envelope on stdout; failure is
one `cws:json {...}` line on stderr. Branch on `error.code`
(`NO_CREDENTIALS`, `PUBLISHER_FORBIDDEN`, `ITEM_NOT_FOUND`,
`UPLOAD_REJECTED`, …), never on the message text. The full table lives in
[`.agents/skills/chrome-web-store-publish/SKILL.md`](../.agents/skills/chrome-web-store-publish/SKILL.md).

**Approval is not a go-live.** `release` uses `DEFAULT_PUBLISH` (publish after
approval) and returns a review state. Report the state from `cws status`; only
`PUBLISHED` in `publishedItemRevisionStatus` means live. For staged publishing,
or an exact package path, use the pass-through script:

```bash
pnpm cws publish --staged        # approved, but deployed by a human
pnpm cws upload .output/postmessage-catcher-X.Y.Z-chrome.zip
```

### Still manual, every time

1. Apply the listing copy from [`../store/README.md`](../store/README.md) and
   upload the six files from `store/assets/`.
2. Fill the privacy practices: single purpose, `storage` justification, data
   usage (website content + web history, local only), remote code = No, and the
   public privacy-policy URL.
3. Paste the reviewer steps; confirm distribution.
4. Read the review outcome in the dashboard and record it.

The Chrome Web Store API v1 retired on 2026-10-15. Under v2 the CLI covers
`upload`, `publish`, `fetchStatus` and `cancelSubmission`; reviews, metrics and
rollback are dashboard-only. The skill in
`.agents/skills/chrome-web-store-publish/` is installed by `cws init`; do not
hand-edit it — rerun the CLI to update it.

## Notes

- Build artifacts belong in GitHub Releases, not in git. `assets/*.zip` must not
  come back.
- `legacy/` documents the v2 implementation used by
  [the research notes](architecture-research.md); leave it untouched.
- Changelogen uses the latest git tag as its range. If no tag exists yet, tag the
  current release before generating the next entry, or it will cover the whole
  history.
