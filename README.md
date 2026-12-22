# Reelbox

A public video gallery with a full player. The owner uploads videos to their own Google
Drive; anyone who opens the site can watch them, with no sign-in.
Live at **https://just-rice.github.io/video-player/**

## What it does

- **The shelf:** every video stands on the home page as a printed box. Its sleeve is made
  from the title, picture and running time (`js/sleeves.js`). Under it, every tape is stacked
  by name, with the ones you haven't finished first. Buttons show one category, the series or
  My List, and search looks through titles, descriptions and categories. Anyone can watch, no
  sign-in. My List and unfinished videos are remembered per device.
- **Sleeves and stickers:** beside the player, pick a colour and a sticker for the box. The
  owner's choice is saved for everyone. A visitor's choice stays on their device, and goes
  along in the link they copy (`#/watch/<id>/pine-wow`).
- **When something goes wrong:** a dropped connection keeps your place and carries on by
  itself, a file the browser can't play offers Google Drive's copy, a change that didn't save
  is never shown as saved, and removing or editing a video can be undone.
- **Series:** give videos the same series name, with a season and episode number, and they
  become one box set on the shelf that opens an episode list by season. The player shows
  the episode list under the video and plays the next episode automatically.
- **Auto-fill from file names:** a new video (uploaded or added from Drive) gets its title,
  and its series, season and episode when the name has them, read from the file name
  (`js/names.js`). `Road.Trip.S01E02.Night.Market.1080p.mp4` arrives as Road Trip, season 1,
  episode 2, "Night Market". An episode of a series already in the gallery takes that
  series' category. Everything can still be changed in Edit.
- **Up next:** when a video ends, the next one starts after a five-second countdown.
- **Hidden manage page** at `/sign-in`: asks for the owner password, then the owner's Google
  sign-in. From there the owner can upload videos, add videos that are already in their
  Google Drive, and set each one's title, description, category, sleeve, picture and subtitles, put it first on the shelf, or remove it.
- **Player:** seek bar with buffering and hover time, play/pause, ±10 s, next video, volume and
  mute, speed (0.25× to 2×), loop, subtitles, quality, picture in picture, full screen,
  keyboard shortcuts, and it remembers volume, speed and where you stopped on each device.
- **Quality:** "The original" plays the stored file. "The spare copy" switches to Google
  Drive's own player, which offers the smaller versions Drive makes of each video.
- **Uploads** go in 16 MB pieces, so large files work and a dropped connection resumes.

**About the password:** this is a static site, so the password check runs in the browser and
only hides the manage page. What actually stops anyone else changing the gallery is Google:
only the Google account that owns the folder can write to it. The repo holds a salted hash,
never the password. To change it, generate a new salt and PBKDF2-SHA256 hash (200,000 rounds)
and replace `ADMIN_SALT` / `ADMIN_HASH` in `js/config.js`.

## How it works

Plain HTML, CSS and JavaScript. No build step and no server of its own.

| File | Job |
| --- | --- |
| `js/config.js` | Google client ID, API key and gallery folder ID |
| `js/drive.js` | Owner sign-in and all Google Drive calls |
| `js/app.js` | The screens: shelf, series, player, manage page, upload queue |
| `js/sleeves.js` | Draws the box sleeves and all the stretched lettering |
| `js/icons.js` | The icon set |
| `DESIGN.md` | The design rules. Read it before changing a screen |
| `sw.js` | Only used before the gallery is public: lets the owner play private files |

The gallery is one small file, `gallery.json`, in a Drive folder ("Reelbox") shared as
"anyone with the link can view". It lists each video with its title, description, thumbnail
and subtitles. Visitors read it with a read-only API key. Videos picked from elsewhere in
Drive stay where they are and are made viewable by link one at a time. The app asks the owner for the
`drive.file` permission only, so it can touch the files it uploaded and nothing else in the
Drive, plus the videos the owner picks in Google's file chooser.

## Setup (one time)

1. **API key:** in the Google Cloud project `reelbox-511219`, APIs & Services → Credentials →
   Create credentials → API key. Restrict it to the Google Drive API and to the website
   `https://just-rice.github.io/*`. Put it in `API_KEY` in `js/config.js`.
2. **Picker:** enable the "Google Picker API" in the same project (needed for "Add from
   Google Drive").
3. **Folder ID:** open `/sign-in`, unlock and sign in; the yellow box shows the folder ID. Put it in `FOLDER_ID` in `js/config.js`.

Until the key and folder ID are filled in, visitors see an empty gallery.

The Google sign-in is in **Testing** mode, so only accounts listed under *Google Auth
Platform → Audience → Test users* can sign in at all.

## Tests

```
node tests/names.test.mjs                       # file-name reading
node tests/sleeves.test.mjs                     # sleeves: lettering fits, colours are readable
node tests/run.mjs tests/autofill.browser.js    # in headless Chrome, with a stand-in for Drive
node tests/run.mjs tests/shelf.browser.js       # shelf, sleeves, undo and recovery
```

## Running it locally

```
python3 -m http.server 8765
```

then open http://localhost:8765 (that address is already allowed for sign-in).
