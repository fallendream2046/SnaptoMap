# Snap to Map (self-hosted)

Pick photos or route screenshots from your library. The app reads the addresses, pins them on a map, and gives you Google Maps and Apple Maps links for each stop.

It is a static site: four files and no server code, build step or account.

| File | What it is |
|---|---|
| `index.html` | The whole app |
| `manifest.webmanifest`, `icon-180.png`, `icon-512.png` | Lets you add it to your home screen like an app |

## Put it online (pick one)

**Netlify Drop (quickest, no account needed to try it)**
1. Unzip `snap-to-map.zip`.
2. Go to app.netlify.com/drop and drag the unzipped folder onto the page.
3. Open the link it gives you.

**GitHub Pages**
1. Create a new repository and upload the four files to it.
2. In the repository, go to Settings > Pages, set Source to "Deploy from a branch", choose `main` and `/ (root)`, and save.
3. Your app will be at `https://<your-username>.github.io/<repo-name>/` after a minute.

**Cloudflare Pages** works the same way: create a project and upload the folder.

Any web host that serves plain files works. Use the `https://` address it gives you.

## Put it on your iPhone home screen

Open your link in Safari, tap Share, then **Add to Home Screen**. It opens full screen like an app.

## How photos are read

Open **Settings** to choose:

- **On this device (default).** Free, and photos never leave your phone. It reads street addresses well, but it can't read the circled stop numbers in delivery apps, so stops are numbered in the order they were found. You can tap **Edit** on any stop to set its number.
- **Claude API.** More accurate, and it reads stop numbers, labels, signs and handwriting. Paste an Anthropic API key from console.anthropic.com. Photos go straight from your browser to Anthropic and are billed to your key. The key stays in your browser, and it is saved only if you tick "Remember". Only enter a key on a copy you host yourself.

Photos with location data and no readable address are pinned where they were taken. Some iPhone photo pickers remove location from photos, so this only works when location is kept.

## The layout

The map fills the whole screen. A small bar at the top shows the stop count, an **Add photos** button and a **☰** menu button.

- **☰ menu** pulls down from the top. It holds everything else: choose photos, paste or import, optimize route, driver manifest, Google Maps directions, copy and CSV export, settings and clear all.
- **Stop list** is a sheet that pulls up from the bottom. Drag the handle (or tap it) to switch between a small bar, half the screen and the full list. Tapping a stop drops the sheet and centres the map on it.
- On a computer screen the stop list sits as a panel on the left instead.

## Stop numbers and cities

- The list is always in stop-number order. A stop without a number gets the next number after the highest one.
- When reading on the device, each stop number gets a second, close-up read: the app finds the circle or badge beside the address, turns it into plain black digits on white and reads it as digits only. This fixes most misread numbers.
- When reading on the device, numbers that break the order of a screenshot (a 71 between 10 and 12, say) are treated as misreads and corrected, and missing ones are counted in from their neighbours. Real gaps, such as stops 3, 4, 9, are kept.
- A stop with no city takes the city, state and ZIP of the stop numbered before it, and says "(city from the stop before)". Tap **Edit** to change it.
- Dark-mode screenshots are flipped to dark text on white before reading, which helps the reader a lot.

## Entry codes

Stops at an address that has entry codes show a yellow 🔑 button with the codes, and their map pin gets a yellow dot. The codes also show in the pin's pop-up and in the driver manifest.

- **Codes list:** the 🔑 button in the top bar drops down the full list of places with codes, like the Bay Route app. Search by address, code or note, filter by area, and tap a place to look it up or edit it. **+ Add place** adds one. Signing in to shared codes is at the bottom of this list.
- **Look up or edit:** tap **Codes** on a stop, or tap the 🔑 button. Tap a code to copy it, or change the codes (separate them with /) and the note, then tap **Save**. **Delete** removes the place. On a stop with no codes yet, **Codes** adds a new place for that address.
- **Matching:** stops are matched by house number and street name, so "3 Plaza View Lane Apt 5" matches "3 Plaza View Ln, Foster City". A different city counts as a different place. Addresses in the "Linked nearby" column share that place's codes.
- **Privacy:** the codes are never part of the app's files or this repository, and never go into Copy list or the stop CSV.

### Sharing codes across devices

On Vercel, the codes can live in a small database so every phone sees the same codes, and an edit on one shows up on the others.

1. In your Snap to Map project on Vercel, open **Storage → Create Database**, pick **Neon (Postgres)**, and connect it to this project. That adds `DATABASE_URL` for you.
2. Under **Settings → Environment Variables**, add `CODES_PASSWORD`, which is the password your devices will use. Optionally add `SESSION_SECRET`, a long random string; changing it signs every device out.
3. Redeploy, either from **Deployments → Redeploy** or by pushing any change.
4. On each device, open **☰ → Entry codes**, type the password and tap **Sign in**. The first device to sign in with codes already on it uploads them to the database.

Each device keeps a copy so codes still show with no signal. Edits made offline wait and upload when you're back online, and the list refreshes when you reopen the app. If the database isn't set up, the codes stay on each device as before.

The function is `api/codes.js`, and it stores places in a `snap_codes` table that it creates itself.

## Chinese / 中文

The app has a Simplified Chinese interface. It switches on by itself when your phone or browser is set to Chinese, and the **中文 / English** button in the ☰ menu switches back and forth. Your choice is remembered. Addresses, notes and the CSV export stay as they are.

应用支持简体中文界面。手机或浏览器语言为中文时会自动使用中文，也可以在 ☰ 菜单中点“中文 / English”切换，选择会被记住。地址、备注和 CSV 导出内容保持原样。

## The map

The map opens on the San Francisco Bay Area, and address lookups prefer results there. A street with no city is looked for only in the Bay Area. **Fit all** (bottom right) zooms to show every stop at any time, or back to the Bay Area when the list is empty.

The map uses OpenStreetMap, and addresses are found with OpenStreetMap's free geocoder (Nominatim, with Photon as a backup). That service allows about one lookup per second, so a 60-stop route takes about a minute to fill in. Results are remembered on your device, so the same address is never looked up twice. It's meant for personal use, not for hundreds of people at once.

If a stop can't be found, it shows "Not found on the map". Tap **Edit**, fix the address, and save.

## Planning a route

These features cover what RouteAtlas does: bulk import, routes with 60+ stops, route optimization and driver manifests.

- **Paste or import addresses** adds many stops at once. Paste one address per line (straight from a spreadsheet works), or choose a CSV file with an Address column, or Street, City, State and ZIP columns. Stop, Note, Latitude, Longitude and Delivered columns are used when present, and stops that already have coordinates skip the map lookup. A CSV saved from this app imports back exactly.
- **Optimize route** puts the stops in the shortest order it can find, starting from the current first stop, and renumbers them. It works on straight-line distance, so real driving distance is a bit longer. Tick **Return to start** for a round trip. **Undo** puts the previous order back.
- The map draws a dashed line through the stops in order, and the panel shows the total distance.
- **Driver manifest** shows a numbered list of stops with notes and a check box for each one. **Print** prints it, and **Copy as text** copies it.
- **Delivered** on each stop crosses it off and greys out its pin. **Navigate to next stop** then opens the next stop that hasn't been delivered.
- **Edit** on a stop also takes a note for the driver, such as a gate code.

## Other buttons (in the ☰ menu)

- **Stops 1–10, 11–20…** open Google Maps directions through those stops in order.
- **Download CSV** downloads every stop, including notes and what's been delivered. You can import it into Google My Maps to see all the stops on one shared map.
- **Copy list** copies the numbered list of addresses.
- **Copy CSV** copies the same data as the CSV file, ready to paste into a spreadsheet.

Your stops are saved in your browser on this device only.
