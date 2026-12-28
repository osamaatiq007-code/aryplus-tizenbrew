# ARY Plus Web for TizenBrew

An unofficial add-on, for personal use, that opens https://aryplus.tv on a Samsung TV and:

- makes the site work with the normal TV remote
- works around a fault that can leave videos frozen on an ad on TVs

It is not made by ARY. It doesn't block ads, unlock paid videos or remove copy protection.
Needs a 2022 or later Samsung TV (Tizen 6.5+).

Tested in desktop Chromium pretending to be a Samsung TV, not on a real TV.

## Install
1. Install TizenBrew on the TV by following https://github.com/reisxd/TizenBrew.
   It needs Developer Mode on the TV and a computer on the same network.
2. Put `package.json` and `remote.js` at the top level of a **public** GitHub repository.
   TizenBrew can only load add-ons that are public on GitHub or npm.
3. In TizenBrew's module manager, add a GitHub module: `your-name/your-repository`.
4. Open "ARY Plus Web" from TizenBrew.

## Remote
| Button | Browsing | Full-screen video |
|---|---|---|
| Arrows | Move the highlight | Left/Right skip 10 seconds, Up/Down show the buttons |
| OK | Open | First press turns the sound on, then pause/play |
| Back | Previous page. On the home page: go to the top, then exit | Leave the video |
| Play, pause, rewind, forward | - | Same as on the button |

- On an episode page, press OK on the video to go full screen.
- In Snips, Up/Down change the clip and Back leaves.
- To type, press OK on a text box.

## If a video doesn't play
Try a free one and one marked "DRM Protected". If only the protected one fails, the TV
or the site is refusing the copy protection, and this add-on can't change that.
