import { HandshakeOutlined, MailOutlined } from '@mui/icons-material';
import { Avatar, Button, Typography } from '@mui/material';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { useState } from 'react';

import { FirstSync } from '../../components/group/first-sync';
import { AuthenticatedLayout } from '../../components/layout/authenticated-layout';
import { LinkButton } from '../../components/ui/links';
import { GROUP_STORE_PREFIX, setupGroupStore } from '../../stores/group';
import { parseInviteHash } from '../../utils/group-link';
import { idHelper } from '../../utils/id';

export const Route = createFileRoute('/groups/join')({
	component: RouteComponent,
	beforeLoad({ location }) {
		const invite = parseInviteHash(location.hash);
		if (!invite) throw redirect({ to: '/groups', replace: true });
		return { invite };
	},
	// The invite is in the hash, which doesn't trigger a reload by itself
	shouldReload: true,
	loader: async ({ context: { invite, ...context } }) => ({
		...invite,
		...context,
		group: await setupGroupStore(
			idHelper.createStoreId(GROUP_STORE_PREFIX, invite.id),
		),
	}),
});

function RouteComponent() {
	const { id, name, user, group } = Route.useLoaderData();
	const hashedId = user.getValue('hashedId') as string;
	const [acceptedId, setAcceptedId] = useState<string | null>(null);
	const hasJoined =
		user.hasRow('groups', id) && group.hasRow('members', hashedId);

	function joinGroup() {
		const joinedAt = Date.now();

		if (!user.hasRow('groups', id)) {
			user.setRow('groups', id, {
				name,
				joinedAt,
			});
		}

		setAcceptedId(id);
	}

	if (acceptedId === id) {
		return (
			<AuthenticatedLayout title="PeerPocket">
				<FirstSync user={user} group={group} groupId={id} groupName={name} />
			</AuthenticatedLayout>
		);
	}

	return (
		<AuthenticatedLayout title="PeerPocket" className="justify-center">
			<div className="flex flex-col items-center gap-8 px-4">
				<Avatar
					className={`size-16 ${hasJoined ? 'bg-success' : 'bg-secondary'}`}
				>
					{hasJoined ? (
						<HandshakeOutlined className="size-8" />
					) : (
						<MailOutlined className="size-8" />
					)}
				</Avatar>
				<div className="text-center">
					<Typography variant="subtitle1" color="textSecondary">
						{hasJoined ? `You've joined` : `You've been invited to`}
					</Typography>
					<Typography variant="h6" component="h1">
						{name}
					</Typography>
				</div>
				<div className="flex w-full flex-col gap-2">
					{hasJoined ? (
						<LinkButton
							variant="contained"
							to="/groups/$groupId"
							params={{ groupId: id }}
							replace
						>
							Go to the group
						</LinkButton>
					) : (
						<Button variant="contained" onClick={joinGroup}>
							Join the group
						</Button>
					)}
					<LinkButton to="/groups" replace>
						{hasJoined ? 'Return home' : 'Cancel'}
					</LinkButton>
				</div>
			</div>
		</AuthenticatedLayout>
	);
}
