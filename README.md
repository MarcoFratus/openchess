# Open Chess

Chess in your browser. No sign-up, nothing to install.

**[Play now](https://marcofratus.github.io/openchess/)**

## Features

- **Play a friend through a link.** Create a game, send the link, and the first person to open it plays against you. Anyone who opens it after that can watch.
- **Play the computer.** Seven bots, from about 400 to 2200. The ratings are rough estimates, not calibrated against real players.
- **Play on one screen.** Two players, with an optional board flip after each move.
- **Full rules.** Castling, en passant, promotion, and draws by stalemate, threefold repetition, the 50-move rule and insufficient material.
- **Clocks and premoves.** From 1 to 30 minutes, with or without increment. Queue as many premoves as you like.
- **Game review.** Accuracy for both players, an evaluation graph and a rating for every move.
- **Your games from elsewhere.** Paste a PGN to review it and keep it in the archive.
- **Practice.** Go back to the mistakes in your reviewed games and find a better move. Solved positions come back after longer and longer breaks.
- **Archive.** The last 200 games with their reviews, saved in your browser. Export them to a file to move them or keep them safe.
- **Free board.** Load a FEN or try out lines from any game, and see the engine's three best lines.

## Run it locally

You need [Node.js](https://nodejs.org) 18 or later. There are no dependencies to install.

```
git clone https://github.com/MarcoFratus/openchess.git
cd openchess
node server.js
```

The terminal prints the addresses to open. To play from another device on the same network, create the link from the network address, not from `localhost`. To use another port, run `node server.js 9000`.

## How online games work

There is no game server. Each browser publishes its own moves and checks that the opponent's moves are legal.

You can see when your opponent disconnects. After a minute away you can claim the win. A claim, on time or for absence, is provisional: when the opponent's browser comes back it either concedes or turns the claim down, and then the game resumes. That way both players end up with the same result.

| Where it runs | Moves travel through | Encryption |
| --- | --- | --- |
| Website | Two public MQTT brokers (EMQX and HiveMQ) | AES-GCM, with the key only in the link |
| `server.js` | The local server, in memory | None: local networks use plain HTTP |

The players' browsers keep the clocks, so this suits friendly games, not tournaments. The public brokers are free and come with no uptime guarantee; one of the two is enough to play.

## Project structure

| Path | Contents |
| --- | --- |
| `public/engine.js` | Rules, search and evaluation |
| `public/app.js` | Interface, game flow, review and online play |
| `public/shared.js` | Saved data shared between tabs |
| `public/games.js` | PGN reading, saved reviews and backups |
| `public/train.js` | Practice on your mistakes: what to ask and when |
| `public/online.js` | Rules for online endings, and who is connected |
| `public/mqtt.min.js` | [MQTT.js](https://github.com/mqttjs/MQTT.js) 5.10.1, unmodified (MIT) |
| `public/data.js` | Bots, time controls, themes and openings |
| `public/pieces.js` | Piece drawings |
| `server.js` | Local server |
| `test/` | Rule tests and bot matches |

## Tests

```
npm test                  # rules (perft, draws, mates, openings), saved data, PGN, backups, practice, online endings, server
node test/levels.js 6 12  # 12 games between the two strongest bots
```

Every push to `main` runs the rule tests, then publishes `public/` to GitHub Pages.
