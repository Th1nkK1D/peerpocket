import { decode, encode } from '@msgpack/msgpack';
import { formatMessage, parsedMessage } from '@peerpocket/libs/message';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react';
import { useWebSocket } from 'react-use-websocket/dist/lib/use-websocket.js';
import SimplePeer from 'simple-peer';
import { getHlcFunctions } from 'tinybase/common';
import { createLocalPersister } from 'tinybase/persisters/persister-browser';
import {
	createCustomSynchronizer,
	type Message,
	type Receive,
	type Synchronizer,
} from 'tinybase/synchronizers/with-schemas';
import * as UiReact from 'tinybase/ui-react/with-schemas';
import {
	createMergeableStore,
	type Row,
	type TablesSchema,
	type ValuesSchema,
} from 'tinybase/with-schemas';

import { createGroupChannel } from './group-channel';
import { reconcileClaims } from './placeholder';

// createCustomSynchronizer takes seconds; a huge value here leaves the
// synchronizer stuck in a syncing state for hours when a peer departs
// mid-request.
const REQUEST_TIMEOUT_SECONDS = 10;
const HEARTBEAT_INTERVAL_MS = 10_000;
// Longer than Chrome's ~1-check/min background timer throttling, so an idle
// but healthy background tab is kept alive instead of closed by mistake.
const HEARTBEAT_TIMEOUT_MS = 70_000;
// Hidden longer than this and the OS may have silently killed the socket
// without a close frame; readyState can't be trusted after resume.
const STALE_HIDDEN_MS = 30_000;

function isE2EAndRelayDisabled(): boolean {
	const seed = import.meta.env.DEV && window.__PEERPOCKET_E2E__?.seed;
	return !!seed && seed.enableRelay !== true;
}

const [, , , decodeHlc] = getHlcFunctions();

type MergeableNode = readonly [content: unknown, hlc?: string, hash?: number];

// HLCs sort lexicographically by time
function latestHlc([content, hlc = '']: MergeableNode): string {
	if (!content || typeof content !== 'object') return hlc;
	return Object.values(content as Record<string, MergeableNode>).reduce(
		(latest, child) => {
			const childHlc = latestHlc(child);
			return childHlc > latest ? childHlc : latest;
		},
		hlc,
	);
}

const openStores = new Map<string, Promise<any>>();

/**
 * Opens a store, or returns the one already open. Every save writes the whole
 * store, so a second copy in the same tab would overwrite the first one's changes.
 */
export function createSyncStore<
	VS extends ValuesSchema,
	TS extends TablesSchema,
>(
	id: string,
	valuesSchema: VS,
	tablesSchema: TS,
): ReturnType<typeof openSyncStore<VS, TS>> {
	const store =
		openStores.get(id) ?? openSyncStore(id, valuesSchema, tablesSchema);
	openStores.set(id, store);
	return store;
}

/** Must run whenever localStorage is changed directly, or the open stores write their old data back */
export function closeStores(ids: Iterable<string> = [...openStores.keys()]) {
	for (const id of ids) {
		openStores.get(id)?.then((store) => store.stopPersisting());
		openStores.delete(id);
	}
}

async function openSyncStore<VS extends ValuesSchema, TS extends TablesSchema>(
	id: string,
	valuesSchema: VS,
	tablesSchema: TS,
) {
	type TableName = Exclude<keyof TS & string, number>;
	type RowValue<N extends TableName> = Row<TS, N, false>;

	const store = createMergeableStore(id)
		.setValuesSchema(valuesSchema)
		.setTablesSchema(tablesSchema);

	// @ts-expect-error https://tinybase.org/guides/persistence/an-intro-to-persistence/
	const persistence = createLocalPersister(store, id);
	await persistence.startAutoPersisting();

	const channel = await createGroupChannel(id);

	if (import.meta.env.DEV && window.__PEERPOCKET_E2E__) {
		window.__PEERPOCKET_E2E_STORES__ ??= {};
		window.__PEERPOCKET_E2E_STORES__[id] = store;
	}

	const { useTable, useValues } = UiReact as UiReact.WithSchemas<
		[typeof tablesSchema, typeof valuesSchema]
	>;

	type withRowId<T> = { id: string } & T;

	function useTableRows<N extends TableName>(name: N): withRowId<RowValue<N>>[];
	function useTableRows<N extends TableName, T>(
		name: N,
		method: (rows: withRowId<RowValue<N>>[]) => T,
	): T;
	function useTableRows<N extends TableName>(
		name: N,
		method: (rows: withRowId<RowValue<N>>[]) => unknown = (rows) => rows,
	) {
		const table = useTable(name, store);
		return useMemo(
			() =>
				method(
					Object.entries(table).map(([id, value]) => ({
						id,
						...value,
					})),
				),
			[table, method],
		);
	}

	function subscribeToChanges(onChange: () => void) {
		const listenerId = store.addDidFinishTransactionListener(onChange);
		return () => {
			store.delListener(listenerId);
		};
	}

	function getLastUpdated() {
		const hlc = latestHlc([store.getMergeableContent()]);
		return hlc ? decodeHlc(hlc)[0] : undefined;
	}

	function useLastUpdated() {
		return useSyncExternalStore(
			subscribeToChanges,
			getLastUpdated,
			getLastUpdated,
		);
	}

	function usePeerSync() {
		const synchronizer = useRef<Synchronizer<any>>(null);
		const messageReceiver = useRef<Receive>(() => {});
		const [onlinePeerCount, setOnlinePeerCount] = useState(0);
		const [isSyncing, setIsSyncing] = useState(false);
		const skipRelay = isE2EAndRelayDisabled();
		const syncDebounceRef = useRef<NodeJS.Timeout>(null);
		const [forceClosed, setForceClosed] = useState(false);
		const hiddenAtRef = useRef<number | null>(null);

		const myPeerIdRef = useRef<string | null>(null);
		const peerConnections = useRef<
			Map<string, { peer: SimplePeer.Instance; connected: boolean }>
		>(new Map());
		const activeTimeouts = useRef<Set<NodeJS.Timeout>>(new Set());

		function trackTimeout(timeout: NodeJS.Timeout) {
			activeTimeouts.current.add(timeout);
		}

		const resetPeerState = useCallback(() => {
			myPeerIdRef.current = null;
			for (const t of activeTimeouts.current) clearTimeout(t);
			activeTimeouts.current.clear();
			if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
			for (const [, conn] of peerConnections.current) {
				conn.peer.destroy();
			}
			peerConnections.current.clear();
			setOnlinePeerCount(0);
			setIsSyncing(false);
			synchronizer.current?.stopSync();
		}, []);

		// Bounce the connect flag back so useWebSocket reopens the socket.
		useEffect(() => {
			if (forceClosed) setForceClosed(false);
		}, [forceClosed]);

		useEffect(() => {
			if (skipRelay) return;

			function handleVisibilityChange() {
				if (document.visibilityState === 'hidden') {
					hiddenAtRef.current = Date.now();
					return;
				}
				if (
					hiddenAtRef.current !== null &&
					Date.now() - hiddenAtRef.current > STALE_HIDDEN_MS
				) {
					resetPeerState();
					setForceClosed(true);
				}
				hiddenAtRef.current = null;
			}

			document.addEventListener('visibilitychange', handleVisibilityChange);
			return () =>
				document.removeEventListener(
					'visibilitychange',
					handleVisibilityChange,
				);
		}, [skipRelay, resetPeerState]);

		// Teardown on unmount — don't rely on useWebSocket's onClose firing.
		useEffect(
			() => () => {
				for (const t of activeTimeouts.current) clearTimeout(t);
				activeTimeouts.current.clear();
				if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
				for (const [, conn] of peerConnections.current) {
					conn.peer.destroy();
				}
				peerConnections.current.clear();
				synchronizer.current?.destroy();
			},
			[],
		);

		const { sendMessage } = useWebSocket(
			import.meta.env.PUBLIC_RELAY_URL,
			{
				retryOnError: true,
				shouldReconnect: () => !skipRelay,
				reconnectAttempts: Number.POSITIVE_INFINITY,
				reconnectInterval: (attempt) => Math.min(1000 * 2 ** attempt, 10_000),
				heartbeat: {
					message: 'ping',
					returnMessage: 'pong',
					interval: HEARTBEAT_INTERVAL_MS,
					timeout: HEARTBEAT_TIMEOUT_MS,
				},
				onOpen() {
					synchronizer.current?.destroy();
					synchronizer.current = createCustomSynchronizer(
						store,
						function send(
							toClientId: string | null,
							...args: [requestId: string, message: Message, body: any]
						) {
							const payload: [any, any, any, any] = [toClientId, ...args];

							if (toClientId !== null) {
								const conn = peerConnections.current.get(toClientId);
								if (conn?.connected) {
									try {
										conn.peer.send(encode(payload));
										return;
									} catch (err) {
										console.warn('[PeerSync] unicast failed:', err);
									}
								}
							}

							channel
								.seal(args)
								.then((sealed) =>
									sendMessage(
										formatMessage({
											type: 'SYNC',
											storeId: channel.topic,
											payload: [toClientId, sealed],
										}),
										// Don't queue for the next socket, where our peer id is stale
										false,
									),
								)
								.catch((err) => console.warn('[PeerSync] seal failed:', err));
						},
						function registerReceive(receive: Receive) {
							messageReceiver.current = receive;
						},
						() => {},
						REQUEST_TIMEOUT_SECONDS,
					);

					synchronizer.current.addStatusListener((_synchronizer, status) => {
						setDebouncedSyncing(status !== 0);
						if (status === 0) {
							reconcileClaims(store);
						}
					});

					sendMessage(
						formatMessage({
							type: 'SUBSCRIBE',
							storeId: channel.topic,
						}),
					);

					synchronizer.current.startSync();
				},
				async onMessage(event: MessageEvent) {
					if (typeof event.data === 'string') return; // heartbeat pong

					const data = await parsedMessage(event.data);

					if (data.storeId !== channel.topic) return;

					switch (data.type) {
						case 'PEER_JOIN':
							if (myPeerIdRef.current === null) {
								myPeerIdRef.current = data.peerId;
							} else if (data.peerId !== myPeerIdRef.current) {
								if (myPeerIdRef.current < data.peerId) {
									connectToPeer(data.peerId);
								}
								// else: remote has smaller ID — they initiate after learning about us
							}
							return;
						case 'PEER_LEAVE':
							{
								const conn = peerConnections.current.get(data.peerId);
								if (conn) {
									conn.peer.destroy();
									peerConnections.current.delete(data.peerId);
									if (connectedCount() === 0) {
										setDebouncedSyncing(false);
									}
								}
							}
							return;
						// Decrypt before the routing checks, so a reset during the await can't slip through
						case 'SIGNAL': {
							const signal = (await openSealed(
								data.signal,
							)) as SimplePeer.SignalData | null;
							if (
								signal &&
								data.toPeerId === myPeerIdRef.current &&
								data.fromPeerId !== myPeerIdRef.current
							) {
								const conn = peerConnections.current.get(data.fromPeerId);
								if (conn) {
									conn.peer.signal(signal);
								} else {
									// Peer not ready yet — connect and retry until ready
									connectToPeer(data.fromPeerId);
									waitForSignal(data.fromPeerId, signal);
								}
							}
							return;
						}
						case 'SYNC': {
							// Drop the transport toClientId; use the relay-stamped sender.
							const [toPeerId, sealed] = data.payload;
							const args = await openSealed(sealed);
							if (
								args &&
								data.fromPeerId &&
								(toPeerId === null || toPeerId === myPeerIdRef.current)
							) {
								messageReceiver.current(
									data.fromPeerId,
									...(args as [string, Message, any]),
								);
							}
							return;
						}
						case 'PEER_CHANGE':
							if (data.count > 1 && data.count > onlinePeerCount) {
								await synchronizer.current?.startSync();
							}
							return setOnlinePeerCount(data.count);
					}
				},
				onClose() {
					resetPeerState();
				},
			},
			!skipRelay && !forceClosed,
		);

		return { onlinePeerCount, isSyncing };

		function setDebouncedSyncing(syncing: boolean) {
			if (syncDebounceRef.current) clearTimeout(syncDebounceRef.current);
			if (syncing) {
				setIsSyncing(true);
			} else {
				syncDebounceRef.current = setTimeout(() => setIsSyncing(false), 500);
			}
		}

		async function openSealed(sealed: Uint8Array) {
			try {
				return await channel.open(sealed);
			} catch (err) {
				console.warn('[PeerSync] open failed:', err);
				return null;
			}
		}

		function connectedCount(): number {
			return Array.from(peerConnections.current.values()).filter(
				(c) => c.connected,
			).length;
		}

		function connectToPeer(remotePeerId: string) {
			if (
				remotePeerId === myPeerIdRef.current ||
				peerConnections.current.has(remotePeerId)
			)
				return;

			const peer = new SimplePeer({
				initiator:
					myPeerIdRef.current !== null && myPeerIdRef.current < remotePeerId,
				config: {
					iceServers: [
						{ urls: 'stun:stun.l.google.com:19302' },
						{ urls: 'stun:global.stun.twilio.com:3478' },
					],
				},
			});

			peerConnections.current.set(remotePeerId, {
				peer,
				connected: false,
			});

			peer.on('signal', (signal) => {
				const fromPeerId = myPeerIdRef.current;
				if (!fromPeerId) return;
				// Sealed so the relay can't swap the DTLS fingerprint and sit in the middle
				channel
					.seal(signal)
					.then((sealed) =>
						sendMessage(
							formatMessage({
								type: 'SIGNAL',
								storeId: channel.topic,
								toPeerId: remotePeerId,
								fromPeerId,
								signal: sealed,
							}),
							false,
						),
					)
					.catch((err) => console.warn('[PeerSync] seal failed:', err));
			});

			peer.on('data', (data: Uint8Array) => {
				const conn = peerConnections.current.get(remotePeerId);
				if (!conn?.connected) return;
				try {
					const decoded = decode(data) as [string | null, any, any, any];
					// Payload starts with toClientId (transport-level); replace with actual sender
					const [, ...rest] = decoded;
					messageReceiver.current(remotePeerId, ...rest);
				} catch (err) {
					console.warn('[PeerSync] decode failed:', err);
				}
			});

			peer.on('connect', () => {
				const conn = peerConnections.current.get(remotePeerId);
				if (conn) {
					conn.connected = true;
					setDebouncedSyncing(true);
				}
			});

			peer.on('close', () => {
				peerConnections.current.delete(remotePeerId);
				if (connectedCount() === 0) {
					setDebouncedSyncing(false);
				}
			});

			peer.on('error', (err) => {
				console.warn('[PeerSync] peer error:', err);
				peer.destroy();
				peerConnections.current.delete(remotePeerId);
				if (connectedCount() === 0) {
					setDebouncedSyncing(false);
				}
			});
		}

		function waitForSignal(fromPeerId: string, signal: any, attempts = 0) {
			const conn = peerConnections.current.get(fromPeerId);
			if (conn) {
				conn.peer.signal(signal);
			} else if (attempts < 20) {
				const t = setTimeout(
					() => waitForSignal(fromPeerId, signal, attempts + 1),
					50,
				);
				trackTimeout(t);
			}
		}
	}

	return {
		...store,
		useTableRows,
		useValues: () => useValues(store),
		useLastUpdated,
		usePeerSync,
		stopPersisting: () => persistence.destroy(),
	};
}
