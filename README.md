# Andy's Photography

A photo and video portfolio that runs on GitHub Pages. You add photos from any device (phone or computer) right on the website. They're saved into this repository, and everyone who visits sees them.

## What's in this folder

| File | What it does |
|---|---|
| `index.html` | The page structure: header, menu, photo viewer, dialogs |
| `css/style.css` | How everything looks |
| `js/util.js` | Small shared helpers |
| `js/state.js` | The photo and album data, plus helpers that read it |
| `js/views.js` | Builds each page: cover, reel, albums, years, tags, about |
| `js/reel.js` | The scrolling reel and the drifting cover photos |
| `js/peek.js` | Photo previews when you hover a tag, album or year (or press and hold on a phone) |
| `js/search.js` | The search screen (magnifying glass, or press / on a computer) |
| `js/menu.js` | The full-screen "+" menu |
| `js/viewer.js` | The full-screen photo view with captions, camera settings, tags and comments |
| `js/slideshow.js` | Full-screen slideshow |
| `js/select.js` | Select mode: favorite, tag, file or delete many photos at once |
| `js/places.js` | The Map page: pins for every place your photos were taken |
| `js/dupes.js` | Duplicate checks when uploading, and **Site → Find duplicates** |
| `js/preview.js` | Makes `preview.jpg`, the picture shown when your link is shared (Discord, iMessage…) |
| `js/owner.js` | Owner-only dialogs: albums and site settings |
| `js/upload.js` | Resizing and uploading photos and videos |
| `js/storage.js` | Saving everything to this GitHub repo |
| `js/usage.js` | The Storage screen: space used by photos, videos and site files |
| `js/main.js` | Starts the site and decides which page to show |
| `data/site.json` | Your albums, captions, tags, favorites and settings (the site writes this) |
| `photos/` | Your uploaded photos and videos (the site writes these) |
| `favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png` | The tab icon and the icon for an iPhone home screen |
| `preview.jpg` | The link-preview picture (the site creates this; don't upload your own copy) |
| `.nojekyll` | Tells GitHub Pages to serve the files as they are |

The `js` files load in the order listed above (see the bottom of `index.html`), and each can use what the ones before it define. If you add a file, add its `<script>` line in the right place.

**Opening it from your computer:** you can double-click `index.html`. Your photos live on GitHub, so the first time, tap **Owner** and sign in. After that, this computer remembers which repo is yours and shows your photos every time you open the file, even if you sign out. Changes you make there save straight to GitHub, just like on the live site.

## Setup (once)

1. **Create a repository** on GitHub, for example `andys-photography`. It must be **Public** for free GitHub Pages, which means anyone can see the photos in the repo.
2. **Upload these files** to it. On the repo page choose *Add file → Upload files*, then drag in everything from this folder, including the `css`, `js`, `data` and `photos` folders and the hidden `.nojekyll` file. On a Mac, press Cmd+Shift+. in Finder to show hidden files. Commit to the `main` branch.
3. **Turn on Pages**: open *Settings → Pages*, then under *Build and deployment* choose *Deploy from a branch*, branch `main`, folder `/ (root)`, and Save. Your site will be at `https://YOUR-USERNAME.github.io/andys-photography/`.
4. **Make a token**: open GitHub *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*.
   - Repository access: *Only select repositories* → `andys-photography`
   - Permissions → Repository permissions → **Contents: Read and write**
   - Choose an expiration (when it expires, make a new one and sign in again)
   - Copy the token (starts with `github_pat_`)
5. **Sign in**: open your site, tap **Owner** at the bottom right, paste the token and tap Connect.

Do step 5 once on each device (and each browser) you want to upload from. Visitors never need it and never see the edit buttons.

**Updating to a new version of the site:** upload the new `index.html`, `README.md`, `css` and `js` folders to replace the old ones. Don't replace `data/site.json` or the `photos` folder; those hold your photos.

## The pages

- **Index (home):** a cover with your name in huge type and photos drifting at different speeds as you scroll. Below it is the reel: every photo in random order, scrolling through the middle, with a numbered list on the sides and the current photo's title underneath. Tap the middle photo to open it.
- **"+" menu:** the "+" at the top opens a full-screen menu with every section and your albums in big type.
- **Albums:** your albums, plus tag buttons to browse by. Hover an album (or press and hold on a phone) to preview a few of its photos, with the cover on top.
- **Favorites:** your personal picks, newest favorite first. Your favorites also show first on the cover.
- **Years:** every year you have photos from. Hover a year (or press and hold on a phone) to preview a few of its photos, and tap one to see them all in order.
- **Tags:** every tag, with how many photos have it. Hover a tag (or press and hold on a phone) to preview a few of its photos.
- **About:** your About text in large type, with your Instagram and email if you add them.
- **Search:** the magnifying glass at the top (or **/** on a computer) searches titles, places, people, tags, notes, albums, camera, year and month as you type. Every word has to match, so `disneyland 2024 night` narrows things down. Tap a photo to open it, or **See all** (or Enter) for the results as a reel.
- **Map:** a pin for every place in your photos, with how many photos are there. Tap a pin (or a name in the list) to see a few of them, and **See all** to scroll through every photo from that place. Zoom all the way out (or tap the globe button under the + and −) and it turns into a slowly spinning 3D globe; tap the globe button again to fly back to your places. The map starts in full color; the half-filled circle button below the globe button switches to a dark map and back, and each visitor's browser remembers their choice. The map comes from OpenFreeMap (free, no key) and is loaded only when someone opens the Map, so it adds nothing to your repo. Map data © OpenStreetMap contributors.
- **Black & white:** in the photo view, the half-filled circle next to the title (or the B key) shows photos in black and white. It stays on as you flip through until you turn it off, and it only changes how they look; your stored photos aren't touched.
- **Slideshow** (in the ☰ options on any photo page) plays the photos full screen, starting from the one you're on. Space pauses, the arrows skip, Esc closes; on a phone, swipe. Videos play through (up to 30 seconds) before moving on.
- **Grid view** (bottom right) switches any photo page between the reel and a tiled grid.

## Adding and editing (owner)

- **＋ Add photos:** pick photos or videos, choose an album (or make a new one) and optional tags for all of them. Dates, the camera name and its settings (aperture, shutter speed, ISO, focal length and lens) are read from the photo automatically when it has that data.
- **Duplicates:** before uploading, the site checks each photo and video against what's already on your site. If one is the exact same file, or looks the same (for example a copy saved from a messaging app), it shows the two side by side and asks: **Skip it**, **Upload anyway**, or, when you're adding to an album, **Add the existing one to** that album, which adds no new copy. The same file picked twice in one upload is skipped automatically. To check photos already on your site, open **Site → Find duplicates…**.
- **White print border:** open any photo and tick or untick **White print border** at the top of the details. When you're signed in, it sets the default for everyone (the same setting as in **Site**). Visitors can switch it too, but only for their own view; their browser remembers it, and nothing on your site changes.
- **Link preview:** when your link is shared in Discord, iMessage and similar apps, it shows a card with one of your photos, your site name and your intro line. The site makes it the first time you sign in (from your newest favorite). To change the photo, open **Site → Link preview**, pick one and tap **Make link preview**. Apps remember previews for a while, so a new one can take time to show up. If you rename the repo or use your own domain, update the two addresses in the `og:` lines near the top of `index.html`.
- **Storage** (in the ☰ options) shows how much space your photos, videos and site files use out of about 1 GB, roughly how many more photos fit, and your biggest items.
- **Open a photo** to add a title, place, people, tags, notes and date, change its albums, set it as the album cover, or delete it.
- **Favorite a photo:** open it and tap the star next to its title (or press **F** on a computer). The star fills in and the photo appears on the Favorites page. Tap again to remove it. Visitors see a filled star on your favorites but can't change it.
- **Select** (in the ☰ options) switches to the grid so you can tap several photos, then **Favorite**, **Tags…** (add or remove), **Album…** (add to one, make a new one, or take them out of the album you're in) or **Delete** them all at once. **Done** or Esc goes back.
- **Map places:** the first time you open the Map, the site looks up each place name once and saves where it is (if it can’t find the exact spot, it puts the pin in the middle of the town after the comma), so visitors' maps load instantly. Pins are locked so you can't move one by accident. To fix a spot, tap the move button (four arrows, under the + and − on the map), drag the pin, then tap the button again to lock them. A pin you moved has a **Put back** button in its popup, and **Put back all moved pins** under the list returns every one to where the map search found it. Places it couldn't find are listed under the map; rename them in the photo (for example `Santa Monica Pier, CA`) or tap **Try again**.
- **Edit album** (inside an album) renames or deletes it. Deleting an album keeps its photos.
- **Site** changes your site name, tagline, cover intro line, About text, Instagram, email, the white print border around opened photos, and comments.
- Wait for the top right to say *Saved ✓* before you close the page.
- **Videos** up to 50 MB can be added. They play silently in the reel and with sound when opened. iPhone videos (.mov) play best in Safari; Chrome and Android may not play some of them.

## Comments (optional)

Visitors can comment on each photo with [giscus](https://giscus.app), which stores comments as GitHub Discussions in your repo. Commenters sign in with a GitHub account.

1. In your repo, open *Settings → General → Features* and turn on **Discussions**.
2. Install the giscus app at https://github.com/apps/giscus and give it access to the repo.
3. At https://giscus.app, enter your repo and choose a category (for example *Announcements*). Then scroll to *Enable giscus* and copy the values of `data-repo`, `data-repo-id`, `data-category` and `data-category-id`.
4. On your site, open **Site → Comments**, paste those four values, and Save.

You can moderate comments in the repo's Discussions tab.

## Safety and limits

- Only someone with your token can change the site. Keep it private. If you lose a device, delete the token on GitHub and make a new one.
- To sign a browser out, open the **+** menu, tap **Owner: signed in · sign out**, then **Disconnect**.
- GitHub suggests keeping a repo under about 1 GB. Photos are shrunk before upload (around 0.3–0.8 MB each with thumbnail), so that's roughly 1,500+ photos, fewer if you add many videos.
- New photos show for visitors after GitHub Pages redeploys, usually about a minute.
