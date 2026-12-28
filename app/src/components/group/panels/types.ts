import type { GroupStore } from '../../../stores/group';
import type { UserStore } from '../../../stores/user';

export interface PanelProps {
	user: UserStore;
	group: GroupStore;
	groupId: string;
	userGroupInfo: {
		id: string;
		name: string;
		[key: string]: unknown;
	};
}
