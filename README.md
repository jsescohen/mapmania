# Mapmania

19 geography games, plus Challenge and Party modes, for Windows and iPhone. Works offline.

## Install

Get the newest version from [Releases](https://github.com/jsescohen/mapmania/releases/latest).

- **Windows:** run `Mapmania-Setup-….exe`. Windows may warn about an unknown publisher, because the app is not signed: choose More info, then Run anyway. When a new version comes out, the app shows "New update available".
- **iPhone:** `Mapmania-….ipa` is unsigned, so it has to be sideloaded with a tool that signs it with your own Apple ID, such as Sideloadly or AltStore. Needs iOS 16.4 or newer.

## Work on it

```
npm ci
npm start                       # build and open the app
npm test                        # rules and data
bash test/play.sh <folder>      # plays every game, saves screenshots
npm run dist                    # Windows installer in release/
```

To release: raise the version in `package.json` and `package-lock.json` (`npm version 0.8.0` does both and makes the tag), then push the commit and the tag. GitHub builds the Windows and iPhone versions and publishes them.

Data sources and their licenses are listed in [src/data/SOURCES.txt](src/data/SOURCES.txt).
