# Putting the game online

`npm run release` runs every test, builds the game and packs it into `release/`. It uploads nothing.

| File | Is |
| --- | --- |
| `autofocus-<version>.zip` | The game by itself. Files only, so any web host will do |
| `autofocus-<version>-server.zip` | The game with its own small server, for playing with friends and the daily board |

## To decide first

These are yours to decide. Nothing in the project depends on the answers yet.

1. **The names and the looks.** Every brand and camera in it is a parody. How far a parody may go differs from
   country to country, and more is allowed for something free than for something that is sold. Ask somebody who
   knows the law where you live before it costs money.
2. **The name of the game.** "Autofocus" is an everyday word, but others may use it for a game or an app
   already. Search the app stores, Steam, itch.io and the trademark registers of the countries you care about.
3. **Free or paid.** Everything used in it allows both (`LICENCES.txt`, made by the build).
4. **With or without friends.** Playing with friends and the daily board need the server to run somewhere. Without
   it, those two pages say so and everything else works.

## Where it lives

**https://willtran87.github.io/project-camera-auto-battler/**, on GitHub Pages.
Every push to `main` checks the types and the rules, builds the game with that address and publishes it, with
`.github/workflows/publish.yml`. If anything fails, the old version stays. The tests in a browser need a graphics card
and don't run there, so run `npm run release` before a push.

There is no server behind it: everything works except playing with friends and the daily board, and those pages say so.

## Where else it can live

**A games site such as itch.io.** Upload `autofocus-<version>.zip` as an HTML game, 1280 by 720, with the
full-screen button on. Turn "mobile friendly" on. Saves are kept per browser. Friends and the daily board
need a server elsewhere: players type its address on the friends page.

**Any web host.** Unpack the zip into a folder. Build with the final address first, so that links show a
picture:

    $env:SITE = 'https://example.com/autofocus/'; npm run release

It has to be served over https, or it can't be installed or played offline.

**Your own server, with friends and the daily board.** Unpack the server zip on a machine with Node 20 or
later and run `node server/server.mjs --port 5311 --proxy`. Put a web server with https in front of it
(Caddy does that with two lines). It keeps the daily scores in `server/data`: that folder is all there is to back up.

## What the server knows

- Tables live in memory only and are gone two hours after the last move.
- A daily score is a name of up to 16 letters that the player typed, a random number that stands for the
  browser, the place, the round and the health that was left. Days are thrown away after two weeks.
- There are no accounts and no cookies. Addresses are only counted for a minute, to stop floods, and never written down.
- Names are shown to others as typed. Anyone can type anything within 16 letters, so look at the board now and
  then. To remove one, stop the server, delete it from `server/data/scores.json`, and start it again.
- Daily results come from the players' own browsers. The server refuses impossible ones, but a determined
  cheat can still send a good one.

In the European Union, say this much on the page where the game lives, along with how to reach you.

## Before every release

- [ ] Raise the version in `package.json`. It shows in the credits and in testers' notes.
- [ ] The first time: have somebody whose language it is read German, Spanish and French in `src/words`. They were
  written by an AI and checked for completeness and fit, not by a native speaker.
- [ ] `npm run test:long`: hours of play at high speed, to catch anything that piles up.
- [ ] `npm run pictures` passes, or the new pictures have been looked at.
- [ ] `npm run film`, if the video of the opening film is shown anywhere and the film or a camera in it has changed.
- [ ] Play one whole run on a real phone, with sound.
- [ ] `npm run release`, with `SITE` set for anywhere but GitHub Pages.
- [ ] Open the packed game from its new address in a private window, and play to round 3.
- [ ] Once more with an old save: it has to survive the change.

Browsers keep a copy of the game for playing offline. After an update, players see "A new version is ready"
the next time they open it.
