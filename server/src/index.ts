import {
	formatMessage,
	parsedMessage,
	type WebsocketMessage,
} from '@peerpocket/libs/message';
import type { Message, Peer } from 'crossws';
import { serve } from 'crossws/server';

import { startUsage } from './usage';

const usage = process.env.STATS_DB
	? startUsage(process.env.STATS_DB)
	: undefined;

const MAX_MESSAGE_BYTES = 8 * 1024 * 1024;
const MAX_TOPICS_PER_PEER = 10;

const peers = new Map<string, Peer>();
const stores = new Map<string, Set<Peer>>();

serve({
	websocket: {
		options: { node: { serverOptions: { maxPayload: MAX_MESSAGE_BYTES } } },
		open(peer: Peer) {
			usage?.connect();
			peers.set(peer.id, peer);
		},
		async message(peer: Peer, { rawData }: Message) {
			const raw = rawData as string | Buffer<ArrayBufferLike>;
			usage?.received(raw.length);
			if (raw.length > MAX_MESSAGE_BYTES) {
				peer.close(1009, 'Message too big');
				return;
			}
			if (raw.length === 4 && raw.toString() === 'ping') {
				send(peer, 'pong');
				return;
			}

			const data = await parsedMessage(raw as Buffer<ArrayBufferLike>).catch(
				() => null,
			);
			if (!isValidMessage(data)) return;
			if (data.type !== 'SUBSCRIBE' && !stores.get(data.storeId)?.has(peer))
				return;

			switch (data.type) {
				case 'SUBSCRIBE': {
					if (
						peer.topics.size >= MAX_TOPICS_PER_PEER &&
						!peer.topics.has(data.storeId)
					)
						return;
					usage?.store(data.storeId);
					let members = stores.get(data.storeId);
					if (!members) {
						members = new Set();
						stores.set(data.storeId, members);
					}
					members.add(peer);
					peer.subscribe(data.storeId);

					const join = formatMessage({
						type: 'PEER_JOIN',
						storeId: data.storeId,
						peerId: peer.id,
					});
					publish(peer, data.storeId, join);
					// Self-join so the new peer discovers its own id
					send(peer, join);
					for (const p of members) {
						if (p !== peer) {
							send(
								peer,
								formatMessage({
									type: 'PEER_JOIN',
									storeId: data.storeId,
									peerId: p.id,
								}),
							);
						}
					}
					broadcastPeerChange(peer, data.storeId);
					return;
				}
				case 'SYNC': {
					usage?.sync();
					usage?.store(data.storeId);
					const toPeerId = data.payload[0];
					const message = formatMessage({
						type: 'SYNC',
						storeId: data.storeId,
						fromPeerId: peer.id,
						payload: data.payload,
					});

					if (toPeerId === null) {
						publish(peer, data.storeId, message);
					} else {
						sendToMember(data.storeId, toPeerId, message);
					}
					return;
				}
				case 'SIGNAL':
					usage?.signal();
					sendToMember(
						data.storeId,
						data.toPeerId,
						formatMessage({ ...data, fromPeerId: peer.id }),
					);
					return;
			}
		},

		close(peer: Peer) {
			usage?.disconnect();
			peers.delete(peer.id);
			peer.topics.forEach((storeId) => {
				const members = stores.get(storeId);
				members?.delete(peer);
				if (members?.size === 0) stores.delete(storeId);
				publish(
					peer,
					storeId,
					formatMessage({
						type: 'PEER_LEAVE',
						storeId,
						peerId: peer.id,
					}),
				);
				broadcastPeerChange(peer, storeId);
			});
		},
	},
	fetch: () => new Response('PeerPocket relay server is running'),
});

function isValidMessage(data: unknown): data is WebsocketMessage {
	const message = data as Record<string, unknown> | null;
	if (typeof message?.storeId !== 'string') return false;
	switch (message.type) {
		case 'SUBSCRIBE':
			return true;
		case 'SYNC':
			return (
				Array.isArray(message.payload) &&
				(message.payload[0] === null || typeof message.payload[0] === 'string')
			);
		case 'SIGNAL':
			return typeof message.toPeerId === 'string';
		default:
			return false;
	}
}

function send(peer: Peer, data: string | Uint8Array) {
	peer.send(data);
	usage?.sent(data.length);
}

function sendToMember(
	storeId: string,
	peerId: string,
	data: string | Uint8Array,
) {
	const p = peers.get(peerId);
	if (p && stores.get(storeId)?.has(p)) send(p, data);
}

function publish(peer: Peer, storeId: string, data: Uint8Array) {
	for (const p of stores.get(storeId) ?? []) {
		if (p !== peer) send(p, data);
	}
}

function broadcastPeerChange(peer: Peer, storeId: string) {
	const message = formatMessage({
		type: 'PEER_CHANGE',
		storeId,
		count: stores.get(storeId)?.size ?? 0,
	});

	publish(peer, storeId, message);
	if (peer.websocket.readyState === 1) send(peer, message);
}
