import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { setupUserStore } from '../../stores/user';
import { activeUserStoreId } from '../../utils/active-user';

export const Route = createFileRoute('/groups')({
	component: RouteComponent,
	async beforeLoad({ location }) {
		const userStoreId = activeUserStoreId.get();

		if (!userStoreId) {
			throw redirect({
				to: '/get-started',
				replace: true,
				search: {
					path: location.pathname,
					params: location.search,
				},
				hash: location.hash,
			});
		}

		return { user: await setupUserStore(userStoreId) };
	},
	loader: ({ context }) => context,
});

function RouteComponent() {
	return <Outlet />;
}
