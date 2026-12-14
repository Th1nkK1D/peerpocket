import { afterAll, beforeAll, expect, test } from 'bun:test';
import { join } from 'node:path';

import {
	formatMessage,
	parsedMessage,
	type WebsocketMessage,
} from '@peerpocket/libs/message';

const PORT = 3097;
let relay: Bun.Subprocess;

beforeAll(async () => {
	relay = Bun.spawn(['bun', join(import.meta.dir, 'index.ts')], {
		env: { ...process.env, PORT: String(PORT), STATS_DB: '' },
		stdout: 'ignore',
		stderr: 'ignore',
	});
	for (let i = 0; i < 50; i++) {
		if (await fetch(`http://127.0.0.1:${PORT}`).catch(() => null)) return;
		await Bun.sleep(100);
	}
	throw new Error('relay did not start');
});

afterAll(() => relay.kill());

async function connect() {
	const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
	ws.binaryType = 'arraybuffer';
	const received: WebsocketMessage[] = [];
	ws.addEventListener('message', async (event) => {
		received.push(await parsedMessage(Buffer.from(event.data)));
	});
	await new Promise((resolve) => ws.addEventListener('open', resolve));
	return { ws, received };
}

async function until<T>(get: () => T | undefined) {
	for (let i = 0; i < 50; i++) {
		const value = get();
		if (value !== undefined) return value;
		await Bun.sleep(20);
	}
	throw new Error('timed out');
}

const ownId = (received: WebsocketMessage[]) =>
	until(() => {
		const join = received.find((m) => m.type === 'PEER_JOIN');
		return join?.type === 'PEER_JOIN' ? join.peerId : undefined;
	});

test('survives malformed messages', async () => {
	const { ws } = await connect();
	ws.send(new Uint8Array([0xc1, 0xc1, 0xc1]));
	ws.send(formatMessage(null as never));
	ws.send(formatMessage({ type: 'SUBSCRIBE' } as never));
	await Bun.sleep(200);

	expect(relay.exitCode).toBeNull();
	const { ws: other, received } = await connect();
	other.send(formatMessage({ type: 'SUBSCRIBE', storeId: 'healthy' }));
	expect(await ownId(received)).toBeString();
	ws.close();
	other.close();
});

test('closes connections that send oversized messages', async () => {
	const { ws } = await connect();
	const closed = new Promise<number>((resolve) =>
		ws.addEventListener('close', (event) => resolve(event.code)),
	);
	ws.send(new Uint8Array(8 * 1024 * 1024 + 1));
	expect(await closed).toBe(1009);
});

test('caps topics per connection', async () => {
	const { ws, received } = await connect();
	for (let i = 0; i <= 10; i++) {
		ws.send(formatMessage({ type: 'SUBSCRIBE', storeId: `topic-${i}` }));
	}
	await until(() =>
		received.find((m) => m.type === 'PEER_JOIN' && m.storeId === 'topic-9'),
	);
	await Bun.sleep(100);
	expect(received.some((m) => m.storeId === 'topic-10')).toBe(false);
	ws.close();
});

test('stamps the signal sender and ignores non-members', async () => {
	const alice = await connect();
	const bob = await connect();
	const mallory = await connect();
	alice.ws.send(formatMessage({ type: 'SUBSCRIBE', storeId: 'signal' }));
	const aliceId = await ownId(alice.received);
	bob.ws.send(formatMessage({ type: 'SUBSCRIBE', storeId: 'signal' }));
	const bobId = await ownId(bob.received);

	const signal = (fromPeerId: string): WebsocketMessage => ({
		type: 'SIGNAL',
		storeId: 'signal',
		toPeerId: aliceId,
		fromPeerId,
		signal: new Uint8Array([1]),
	});
	mallory.ws.send(formatMessage(signal('spoofed')));
	bob.ws.send(formatMessage(signal('spoofed')));

	await until(() => alice.received.find((m) => m.type === 'SIGNAL'));
	await Bun.sleep(100);
	const signals = alice.received.filter((m) => m.type === 'SIGNAL');
	expect(signals).toHaveLength(1);
	expect(signals[0]).toMatchObject({ fromPeerId: bobId });

	for (const { ws } of [alice, bob, mallory]) ws.close();
});
