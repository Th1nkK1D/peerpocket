<div align="center">

<img src="app/public/favicon-512x512-20261214.png" alt="PeerPocket icon" width="256" />

# PeerPocket

Your (PWA) Peer-to-peer expense tracker

</div>

> **PeerPocket is in early development**, we might ship a new version which is not compatible with your existing data. Please understand that you might lose your data anytime.

## How does it work?

PeerPocket never store your data outside your devices, instead **the same expense group data on all online devices will be synced** via our tiny WebSocket relay server. Technically, subscribing to the same WebSocket topic derived from a random generated group ID. Everything passing through the relay is end-to-end encrypted with a key derived from the same ID, which never leaves your devices, so the relay can't read or tamper with your data: it never learns the group ID, and can't see member names, expenses, amounts, notes, or splits. It still sees who is online, message sizes and timing, and IP addresses.

```mermaid
flowchart LR
	subgraph A["Your device"]
		SA[("Group data<br/>local storage")]
		KA["Group ID → topic + key"]
	end
	subgraph B["Friend's device"]
		SB[("Group data<br/>local storage")]
		KB["Group ID → topic + key"]
	end
	R{{"Relay server<br/>sees only the topic,<br/>who is online and ciphertext"}}

	A -.->|"1. Invite link / QR code<br/>shares the group ID"| B
	A <==>|"2. Encrypted changes"| R
	R <==>|"2. Encrypted changes"| B
	A <-.->|"3. Direct WebRTC,<br/>when both can reach each other"| B
```

1. Joining a group means receiving its ID from a member, through an invite link or QR code. Each device derives a relay topic and an encryption key from that ID.
2. Online devices subscribe to the same topic and exchange encrypted changes through the relay, which only forwards them.
3. Devices also use the relay to set up a direct WebRTC connection and sync over it when the network allows.

Changes made offline are kept on the device and merged automatically ([TinyBase](https://tinybase.org/) mergeable store) the next time members are online together.

### Third-party services

Besides the relay, the app talks to:

- Google and Twilio STUN servers, which see your IP address, to set up direct WebRTC connections.
- [jsDelivr](https://www.jsdelivr.com/) CDN for currency exchange rates, and for the QR scanner engine on browsers without built-in QR detection.

## Tech Stack

- [Bun](https://bun.sh/)
- WebSocket and [MessagePack](https://msgpack.org/)
- [React](https://react.dev/) with [TanStack Start](https://tanstack.com/start) on [Vite](https://vite.dev)
- TanStack [Router](https://tanstack.com/router/) and [Form](https://tanstack.com/form/)
- [Tinybase](https://tinybase.org/)
- [MUI](https://mui.com/) and [Tailwind CSS](https://tailwindcss.com)

## Development

Requires [Bun](https://bun.sh/).

```sh
bun install
echo "PUBLIC_RELAY_URL=ws://localhost:3000" > app/.env
bun run dev    # app on http://127.0.0.1:8000, relay on :3000
bun run check  # type check
bun run lint
bun run test   # relay tests and Playwright e2e
```

## Relay Server

The [relay server](https://peerpocket-relay.th1nkk1d.xyz) runs on Node in [Termux](https://termux.dev) on my old Pixel 7a, which now serves as my home lab. `bun run build` bundles it into a single `server/dist/server.js` with no dependencies to install. Its service definition lives in [termux-sv](https://github.com/Th1nkK1D/termux-sv/blob/main/peerpocket/run).

To use your own relay, set `PUBLIC_RELAY_URL` when building the app and allow it in the `connect-src` of [`app/public/_headers`](app/public/_headers).
