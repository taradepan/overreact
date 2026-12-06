# Chrome Web Store Listing — Overreact

> Last Updated: 2026-12-06

Everything to paste into the Chrome Developer Dashboard. Items marked **TODO (owner)** need a
decision or an asset only the publisher can supply. This file is not part of the upload:
`bun run zip` packages `dist/extension` only.

## Store Listing

**Extension Name** [REQUIRED]

Overreact: Gesture Meme Effects for Google Meet™

> This is `name` in `manifest.json` (the store shows it as the title; 75 characters at most).
> `short_name` is `Overreact`, used where space is tight.

**Short Description** [REQUIRED] (also `description` in `manifest.json`)

Gesture-triggered meme effects on your Google Meet camera. Runs fully on your device.

**Detailed Description** [REQUIRED]

```
Overreact puts meme effects on your Google Meet camera when you make a gesture. Give a thumbs up, cross your fingers or throw a peace sign, and everyone in the call sees the effect on your video.

• 32 meme effects, each started by its own hand gesture, pose or facial expression
• You stay in the picture: effects are drawn around and behind you
• Other people see the effects without installing anything
• Works together with Meet's own blur and backgrounds
• No account, no ads

HOW TO USE
1. Install Overreact, then reload any Google Meet tab that is already open.
2. Join a call with your camera on, make a gesture and hold it for a moment.
3. Click the Overreact icon in the toolbar to see every gesture, switch effects on or off, or preview one. Alt+Shift+X in Meet ends an effect early.

PRIVACY
Overreact does not collect any data. Your camera picture is examined on your own device to spot gestures and is never recorded, saved or sent anywhere. Only your settings are saved, locally in your browser.

Found a bug or have an idea? hi@taradepan.dev

Google Meet is a trademark of Google LLC. Use of this trademark is subject to Google Permissions. Overreact is not affiliated with or endorsed by Google.
```

> The attribution sentence is the one the store's branding page asks for when a title names a
> Google product (https://developer.chrome.com/docs/webstore/branding, read 2026-12-06). Keep it in the description.

> Kept out of the listing on purpose: the names of individual effects that refer to films, shows or
> other brands. Name gestures, not franchises, in the title, description and screenshots.

**Category** [REQUIRED]

Just for Fun

**Single Purpose** [REQUIRED]

Adds gesture-triggered meme effects to the user's own camera video in Google Meet.

**Primary Language** [REQUIRED]

English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `extension/icons/icon-128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ✅ Uploaded 2026-12-06 | The popup in two states, idle and with an effect running. Kept outside the repository. |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ⬜ Not created | **TODO (owner)** |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ⬜ Not created | **TODO (owner)** |
| Small Promo Tile [RECOMMENDED] | 440×280 | ⬜ Not created | |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | |

### Screenshot Notes

Screenshots must show a real person, so the publisher has to take them (use your own face, or
someone who agreed to it).

1. A Meet call with an effect running on your tile. Pick an effect with no film or brand reference
   (for example the thumbs-up or peace-sign effect).
2. The same call with Meet's background blur on and an effect running, to show they work together.
3. The toolbar popup open over a Meet call, showing the list of gestures and switches. Search for a
   plain gesture first (for example "thumbs"), so the rows in the picture name no film or show.

Take them in a 1280×800 window, or crop to that size. Do not show other people's faces or a meeting
code.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `storage` | permissions | Saves the user's settings on their device: the master on/off switch, which meme effects are switched on or off, and the previous set of switches for the Undo button. Nothing else is stored and nothing is synced. |
| `https://meet.google.com/*` | content script match (host access) | The extension's only function is to draw meme effects onto the camera video the user sends in Google Meet. To do that it must run on Meet pages, where it passes the user's camera video through an on-device effect step before Meet sends it. It runs on no other site. |

**Remote code:** No. All scripts, the gesture-detection library and its model files are inside the
package. The extension's content security policy (`default-src 'self'`, `connect-src 'self'`) lets
extension pages load from and connect to the extension's own files only.

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No

The camera picture is processed in memory on the device, frame by frame, to detect gestures and
draw effects. It is not stored, logged or transmitted. The only stored data is the user's settings,
in `chrome.storage.local` (not synced).

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | No | No | | No |
| Health info | No | No | | No |
| Financial info | No | No | | No |
| Authentication info | No | No | | No |
| Personal communications | No | No | | No |
| Location | No | No | | No |
| Web history | No | No | | No |
| User activity | No | No | | No |
| Website content | No | No | | No |

> **Declared in the dashboard (2026-12-06): none of the nine data types is ticked.** The form asks
> "What user data do you plan to collect from users now or in the future?", and the extension
> collects none: the camera picture is examined in memory and is never stored or sent. No label
> fits a camera picture either ("Personally identifiable information" lists name, address, email
> address, age and identification number; "Website content" is the content of pages).
>
> The store's User Data FAQ (read 2026-12-06,
> https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) says extensions must
> disclose how they handle user data "even when data is processed or stored locally". That
> disclosure is made in the privacy policy (`PRIVACY.md`) and under PRIVACY in the description.
> Neither that FAQ nor the dashboard's own help page says how to tick the boxes for data that is
> only processed in memory, so this is a judgement. If a reviewer asks for a different answer,
> change the boxes and this note together: the form, the policy and the behaviour must agree.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL** [REQUIRED]

https://overreact.meme/privacy

> The site renders `PRIVACY.md` at this address. Live since 2026-12-06 (answered 200 that day).
> The website counts visits with Cloudflare Web Analytics; the policy's "The Website" section says so.
> The extension itself has no analytics, so the data answers above do not change.

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name** [REQUIRED]: Taradepan Raja

**Contact Email** [REQUIRED]: hi@taradepan.dev (shown publicly on the listing; verified 2026-12-06)

**Support URL / Email** [RECOMMENDED]: hi@taradepan.dev (add the repository's Issues page once it is public)

**Homepage URL** [RECOMMENDED]: https://overreact.meme

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 0.1.0 | 2026-12-06 | First release: 32 gesture-triggered meme effects for Google Meet, popup with per-effect switches, search and preview. | Submitted for review 2026-12-06 |

> Store screenshots must show the current popup: warm black with a yellow accent, yellow icon.

## Releasing an update

**For now every version is uploaded by hand** (decided 2026-12-06): push the tag, download the ZIP from
the GitHub release it makes, then in the Developer Dashboard open the item, Package, "Upload new
package", and submit for review. The store job below stays skipped until its variables exist; the
rest of this section describes that automatic route for later.

The first version is uploaded by hand in the Developer Dashboard: the store's API cannot create an
item. From the second version on, pushing a tag does the rest (`.github/workflows/release.yml`):

1. it runs the unit tests and builds the ZIP from the tagged commit;
2. it publishes that ZIP, with its SHA-256 sum, as a GitHub release;
3. after a person approves it, it uploads the same ZIP to the Chrome Web Store (API v2) and submits it
   for review.

When the review passes, the version is staged: you publish it with one click in the Developer
Dashboard, within 30 days. Chrome then updates every installed copy by itself; the extension needs
no update code. (The last click is deliberate: it sits behind the Google account, so a pushed tag
alone can never reach users. `DEFAULT_PUBLISH` in the workflow would publish straight after review.) A version that asks for a new permission is switched off
on each user's browser until they accept it.

### Each release

1. Set the new version in `manifest.json`, and run `bun pm version <x.y.z> --no-git-tag-version` so that
   `package.json` matches it. The version must be higher than the published one.
2. Add a row to "Version History" above.
3. Run `bun run test` and `node test/e2e-extension.mjs <photos-dir> <work-dir>`, and try the build in a
   real Meet call. The workflow runs the unit tests only.
4. Commit, then tag that commit `v<x.y.z>` and push the branch and the tag.
5. On the repository's Actions page, approve the "Chrome Web Store" job.
6. When Google's review has passed, open the item in the Developer Dashboard and publish the staged
   version.

The API changes the package only. Listing text, screenshots, the privacy answers and visibility are
changed in the dashboard. If an earlier version is still waiting for review, cancel that review in
the dashboard first.

### One-time set-up

No password or key is stored in GitHub: the workflow signs in to Google with a short-lived token
that Google issues to this repository only (Workload Identity Federation). Until the two store
variables below exist, the store job is skipped and a tag only makes a GitHub release.

1. **Google Cloud project.** Create one, and enable the "Chrome Web Store API" in it.
2. **Service account.** Create one in that project. It needs no roles.

   ```sh
   gcloud iam service-accounts create "overreact-release" --project "${PROJECT_ID}"
   ```

3. **Developer Dashboard.** On the Account page, add the service account's email address
   (`overreact-release@<project id>.iam.gserviceaccount.com`). A publisher can have one.
4. **Let one job of this repository, and nothing else, act as that service account.** Replace
   `${PROJECT_ID}` and `${REPO}` (`owner/name`). The condition admits only a job that runs in the
   `chrome-web-store` environment of this repository, which is the job a person has to approve.

   ```sh
   gcloud iam workload-identity-pools create "github" \
     --project="${PROJECT_ID}" --location="global" --display-name="GitHub Actions Pool"

   gcloud iam workload-identity-pools providers create-oidc "overreact" \
     --project="${PROJECT_ID}" --location="global" --workload-identity-pool="github" \
     --display-name="Overreact repository" \
     --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository,attribute.repository_owner=assertion.repository_owner" \
     --attribute-condition="assertion.repository == '${REPO}' && assertion.environment == 'chrome-web-store'" \
     --issuer-uri="https://token.actions.githubusercontent.com"

   # Prints the pool's full id, used as ${POOL_ID} below.
   gcloud iam workload-identity-pools describe "github" \
     --project="${PROJECT_ID}" --location="global" --format="value(name)"

   gcloud iam service-accounts add-iam-policy-binding "overreact-release@${PROJECT_ID}.iam.gserviceaccount.com" \
     --project="${PROJECT_ID}" --role="roles/iam.workloadIdentityUser" \
     --member="principalSet://iam.googleapis.com/${POOL_ID}/attribute.repository/${REPO}"

   # Prints the provider's name, used as GCP_WORKLOAD_IDENTITY_PROVIDER below.
   gcloud iam workload-identity-pools providers describe "overreact" \
     --project="${PROJECT_ID}" --location="global" --workload-identity-pool="github" --format="value(name)"
   ```

   These settings can take five minutes to take effect.
5. **GitHub, repository variables** (Settings > Secrets and variables > Actions > Variables). None
   of these is a secret.

   | Variable | Value |
   |---|---|
   | `CWS_PUBLISHER_ID` | Developer Dashboard, Publisher > Settings |
   | `CWS_ITEM_ID` | the item's 32-character id, on its Package tab |
   | `GCP_WORKLOAD_IDENTITY_PROVIDER` | the provider's name printed in step 4 |
   | `GCP_SERVICE_ACCOUNT` | the service account's email address |

6. **GitHub, environment** (Settings > Environments). Create `chrome-web-store` and add yourself
   under "Required reviewers", so that nothing reaches the store without a person's approval. On a
   free plan, environments work in a public repository only.

> Written from Google's and GitHub's documentation as read on 2026-12-06: the store API pages
> (`developer.chrome.com/docs/webstore/using-api`, `/service-accounts`) and the README of
> `google-github-actions/auth`. The condition in step 4 is stricter than that README's example, which
> admits a whole owner; it uses the `repository` and `environment` claims that GitHub's OIDC reference
> lists. **The workflow has not run yet.** If its sign-in step
> reports that the "IAM Service Account Credentials API" is not enabled, enable that API in the
> project.

## Review Notes

### Known Issues / Limitations

- **Runs in the page's main world.** One content script uses `"world": "MAIN"` so it can pass the
  camera video through the effect step before Meet sends it. It reads no page data and makes no
  network requests. If a reviewer asks, this is the reason.
- **Bundled detection library.** The hand, face and pose detection library ships minified by its
  publisher (`node_modules/@mediapipe/tasks-vision`, Apache-2.0) with WebAssembly files. It is
  unmodified; its licence file is in the package. This is minified, not obfuscated.
- **The library's usage metrics are refused.** That library tries to send usage metrics. The engine
  frame refuses any request that is not for the extension's own files before it starts, and the
  extension's policy (`connect-src 'self'`) blocks whatever does not pass through that check.
  Nothing is sent, and the Errors page stays empty. The frame also drops three start-up notes the
  library writes as warnings (matched by their text); every other warning or error is kept.
- **A Meet tab open before install needs a reload** before effects work. The popup says so. The
  same goes for a Meet tab that was open while the extension was updated or switched off.
- **The self-view is covered during an effect.** Meet mirrors the user's own preview, which would mirror an
  effect's text. While an effect runs, the extension lays a canvas over that preview (added next to
  the page's video element, removed when the effect ends) showing the effect drawn for the mirrored
  view. If the canvas cannot be placed exactly, the preview is shown unmirrored instead (a style
  change on the video element, put back when the effect ends).
- **A self-view tile made mid-effect is not covered.** If Meet creates a new tile for the user's own
  picture while an effect is running, that tile shows the effect mirrored until the next effect starts.
- **Package size** is about 22 MB zipped, almost all of it the detection models.

### Pre-publish checklist

- [x] Final name chosen (Overreact), set in `manifest.json` and everywhere listed under "Forking under another name" in `CONTRIBUTING.md`
- [x] `bun run test` and `node test/e2e-extension.mjs <photos-dir> <work-dir>` pass (the unit tests do not load the extension in a browser)
- [x] `bun run zip`; upload `dist/extension.zip`
- [ ] Load `dist/extension` unpacked and try it in a real Meet call: blur on, camera off and on, present a tab
- [x] At least one 1280×800 screenshot uploaded
- [x] Privacy policy URL is live and matches the data disclosure
- [x] Contact email is one you read

### Rejection History

None.
