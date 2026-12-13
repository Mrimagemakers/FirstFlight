# First Flight on SideQuest: submission kit

Everything for the SideQuest listing form, field by field.

## Files in this folder
| SideQuest field | File |
|---|---|
| Banner (2048 × 370) | `banner-2048x370.png` |
| Icon (580 × 470) | `icon-580x470.png` |
| Featured banner request (2048 × 500) | `featured-banner-2048x500.png` |
| Screenshots (1920 × 1080) | `screenshot-1-bay` … `screenshot-5-alpine` |
| App download | `FirstFlight-1.0.0-quest.apk` |

**App download URL:**
`https://github.com/Mrimagemakers/FirstFlight/raw/main/store/sidequest/FirstFlight-1.0.0-quest.apk`

## Form fields
- **App name:** First Flight
- **Package name:** `com.pengamepublishing.firstflight`
- **Version code / name:** 1 / 1.0.0. Raise the version code by 1 on every update.
- **Summary:** Fly 19 aircraft over 13 worlds in VR, then practise real airport and airline jobs.
- **Search tags:** flight, flight simulator, airplanes, jets, education, careers, aviation, simulation, racing, webxr
- **Devices:** Quest 2, Quest 3, Quest 3S, Quest Pro
- **Comfort:** Moderate. Flying moves the player. 3rd person in VR turns only with the plane's heading, and seated play is supported.
- **Seated only:** No. It plays seated or standing.
- **License:** Pre-Release if you want early-access feedback first; otherwise list it as free.
- **Video:** optional. Upload `assets/video/hero-*.mp4` to YouTube as a short trailer and paste the link.

## Description (paste as markdown)
```
**Fly 19 aircraft over 13 worlds, then step into a real aviation career.**

First Flight is a flying game and an aviation training lab in one. Take off in a trainer, an aerobatic plane, a 1940s warbird, a jumbo jet, an interceptor or a stealth flying wing, and fly over Alpine Lakes, Red Rock Canyon, Glacier Fjords, the Roof of the World, Golden Bay and more.

**Play your way**
- 1st person from a detailed cockpit with working instruments, or 3rd person behind the aircraft
- Full VR on Quest, with a comfort-friendly 3rd-person VR view
- Quest controllers, hand tracking, gamepads, flight sticks, yokes and pedals

**Challenges and ranks**
- Ring races with gold, silver and bronze medals
- Star hunts and scored landing challenges
- A 12-mission campaign
- Earn XP and climb 11 pilot ranks, from Cadet to Sky Legend, on the leaderboards

**Learn real aviation work**
Walk a working ramp, find cabin safety equipment, open up an engine in the hangar and do a preflight walkaround. The built-in careers hub covers airport, airline and maintenance jobs, with a 90-day new-hire plan.

First Flight is an educational simulation. It does not give flight-training credit or certification.

By PenGame Publishing, LLC.
```

## Before you submit (one-time)
1. **Let the app open full screen.** Add the First Flight entry to `https://mrimagemakers.github.io/.well-known/assetlinks.json` (the same file that already lists World of Coasters and Queen of the Seas):
   ```json
   {
     "relation": ["delegate_permission/common.handle_all_urls"],
     "target": {
       "namespace": "android_app",
       "package_name": "com.pengamepublishing.firstflight",
       "sha256_cert_fingerprints": ["9F:6A:57:F3:A3:CC:E0:33:36:AD:45:9A:39:A5:AF:52:DE:A8:4A:4A:2A:3E:16:22:DF:44:51:DA:DB:10:58:36"]
     }
   }
   ```
   Without it, Meta says an immersive web app will not launch.
2. **Test on your Quest.** With Developer Mode on, install the APK with SideQuest's "Install APK" button, then open First Flight from **Unknown Sources**. It should go straight into VR at the airfield.
3. **Keep the signing key safe.** `firstflight.keystore` and its password are not in this repository. You need the same key for every update, or SideQuest and Quest will refuse the new version.

## Updating later
The app loads the live game from `https://mrimagemakers.github.io/FirstFlight/`. Pushing to GitHub updates every player straight away, with no new APK needed. Rebuild the APK only to change the app's name, icon or package settings: raise the version code, sign it with the same key, and replace the file here.
