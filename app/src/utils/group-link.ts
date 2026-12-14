export interface GroupInvite {
	id: string;
	name: string;
}

const JOIN_PATH = '/groups/join';

export function toInviteHash({ id, name }: GroupInvite) {
	return new URLSearchParams({ id, name }).toString();
}

export function createInviteLink(invite: GroupInvite) {
	return `${window.location.origin}${JOIN_PATH}#${toInviteHash(invite)}`;
}

export function parseInviteHash(hash: string): GroupInvite | null {
	const params = new URLSearchParams(hash.replace(/^#/, ''));
	const id = params.get('id')?.trim();
	const name = params.get('name')?.trim();

	return id && name ? { id, name } : null;
}

export function parseGroupJoinUrl(rawValue: string): GroupInvite | null {
	try {
		const url = new URL(rawValue.trim(), window.location.origin);
		// Signed-out invitees get redirected to the get-started route (formerly "/"), so this is the URL they can copy
		const isJoinUrl =
			url.pathname === JOIN_PATH ||
			(['/', '/get-started'].includes(url.pathname) &&
				url.searchParams.get('path') === JOIN_PATH);

		return isJoinUrl ? parseInviteHash(url.hash) : null;
	} catch {
		return null;
	}
}
