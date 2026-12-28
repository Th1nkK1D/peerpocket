import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import MoreVert from '@mui/icons-material/MoreVert';
import PeopleIcon from '@mui/icons-material/People';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import StackedBarChartOutlined from '@mui/icons-material/StackedBarChartOutlined';
import {
	BottomNavigation,
	BottomNavigationAction,
	CircularProgress,
	Paper,
	Typography,
} from '@mui/material';
import { createFileRoute, redirect } from '@tanstack/react-router';
import dayjs from 'dayjs';
import { useCallback, useEffect, useRef } from 'react';
import * as z from 'zod';

import { archiveMenuItem } from '../../components/group/archive-menu-item';
import { ExpensesPanel } from '../../components/group/panels/expenses-panel';
import { MembersPanel } from '../../components/group/panels/members-panel';
import { SummaryPanel } from '../../components/group/panels/summary-panel';
import { AuthenticatedLayout } from '../../components/layout/authenticated-layout';
import { ActionMenu } from '../../components/ui/action-menu';
import { GROUP_STORE_PREFIX, setupGroupStore } from '../../stores/group';
import { formatRelativeDay, safeFileName } from '../../utils/format';
import { buildTransactionsCsv, downloadCsv } from '../../utils/group-csv';
import { idHelper } from '../../utils/id';

const tabs = [
	{
		key: 'summary',
		label: 'Summary',
		Panel: SummaryPanel,
		icon: <StackedBarChartOutlined />,
	},
	{
		key: 'expenses',
		label: 'Expenses',
		Panel: ExpensesPanel,
		icon: <ReceiptLongIcon />,
	},
	{
		key: 'members',
		label: 'Members',
		Panel: MembersPanel,
		icon: <PeopleIcon />,
	},
] as const;

const searchSchema = z.object({
	tab: z.enum(tabs.map((t) => t.key)).default('expenses'),
});

export const Route = createFileRoute('/groups/$groupId')({
	component: RouteComponent,
	validateSearch: searchSchema,
	async beforeLoad({ params, context }) {
		const { user } = context;

		if (!user.hasRow('groups', params.groupId)) {
			throw redirect({
				to: '/groups',
				replace: true,
			});
		}

		const groupStoreId = idHelper.createStoreId(
			GROUP_STORE_PREFIX,
			params.groupId,
		);

		const group = await setupGroupStore(groupStoreId);
		const hashedId = user.getValue('hashedId') as string;

		if (!group.hasRow('members', hashedId)) {
			group.setRow('members', hashedId, {
				name: user.getValue('name') as string,
				joinedAt: user.getCell('groups', params.groupId, 'joinedAt'),
			});
		}

		return {
			...context,
			userGroupInfo: {
				id: params.groupId,
				...context.user.getRow('groups', params.groupId),
			},
			group,
		};
	},
	loader: ({ context }) => context,
});

function RouteComponent() {
	const { user, group, userGroupInfo } = Route.useLoaderData();
	const { onlinePeerCount, isSyncing } = group.usePeerSync();
	const lastUpdated = group.useLastUpdated();
	const others = `${onlinePeerCount - 1} ${onlinePeerCount === 2 ? 'other' : 'others'}`;
	const { groupId } = Route.useParams();
	const { tab } = Route.useSearch();
	const navigate = Route.useNavigate();

	const [{ archivedAt } = {}] = user.useTableRows('groups', (groups) =>
		groups.filter((g) => g.id === groupId),
	);

	function exportCsv() {
		const csv = buildTransactionsCsv({
			members: group.getTable('members'),
			expenses: group.getTable('expenses'),
			splits: group.getTable('splits'),
		});
		downloadCsv(
			csv,
			`${safeFileName(userGroupInfo.name)}-transactions-${dayjs().format('YYYYMMDD')}.csv`,
		);
	}

	const activeTab = tabs.findIndex((t) => t.key === tab);
	const scrollContainerRef = useRef<HTMLDivElement>(null);
	const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
	const isScrollingRef = useRef(false);
	const isFirstRenderRef = useRef(true);

	useEffect(() => {
		const container = scrollContainerRef.current;
		const panel = panelRefs.current[activeTab];
		if (container && panel) {
			isScrollingRef.current = true;
			container.scrollTo({
				left: panel.offsetLeft,
				behavior: isFirstRenderRef.current ? 'instant' : 'smooth',
			});
			isFirstRenderRef.current = false;
			setTimeout(() => {
				isScrollingRef.current = false;
			}, 500);
		}
	}, [activeTab]);

	useEffect(() => {
		const container = scrollContainerRef.current;
		if (!container) return;

		const observer = new IntersectionObserver(
			(entries) => {
				if (isScrollingRef.current) return;

				for (const entry of entries) {
					if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
						const index = panelRefs.current.indexOf(
							entry.target as HTMLDivElement,
						);
						if (index !== -1 && index !== activeTab) {
							navigate({
								search: { tab: tabs[index].key },
								replace: true,
								resetScroll: false,
							});
						}
					}
				}
			},
			{
				root: container,
				threshold: 0.5,
			},
		);

		for (const panel of panelRefs.current) {
			if (panel) observer.observe(panel);
		}

		return () => observer.disconnect();
	}, [activeTab, navigate]);

	const handleTabChange = useCallback(
		(_: React.SyntheticEvent, newValue: number) => {
			// The router's default scroll reset would cancel the smooth panel scroll
			navigate({
				search: { tab: tabs[newValue].key },
				replace: true,
				resetScroll: false,
			});
		},
		[navigate],
	);

	const setPanelRef = useCallback(
		(index: number) => (el: HTMLDivElement | null) => {
			panelRefs.current[index] = el;
		},
		[],
	);

	return (
		<AuthenticatedLayout
			title={userGroupInfo.name}
			className="!p-0"
			actions={
				<ActionMenu
					ariaLabel="Group settings"
					buttonProps={{ color: 'inherit', size: 'medium' }}
					triggerIcon={<MoreVert />}
					items={[
						{
							label: 'Export expenses',
							icon: <FileDownloadOutlined fontSize="small" />,
							onClick: exportCsv,
						},
						archiveMenuItem(user, groupId, archivedAt),
					]}
				/>
			}
		>
			<Paper elevation={1} className="rounded-none">
				<div className="flex flex-row items-center gap-2 pt-1.5 pr-3 pb-1 pl-4">
					{isSyncing && onlinePeerCount > 1 ? (
						<CircularProgress size={8} className="text-success" />
					) : (
						<div
							className={`size-2 shrink-0 rounded-full ${
								onlinePeerCount === 0
									? 'bg-error'
									: onlinePeerCount === 1
										? 'bg-warning'
										: 'bg-success'
							}`}
						>
							<div className="size-2 animate-ping rounded-full bg-inherit"></div>
						</div>
					)}
					<Typography variant="caption" color="textSecondary">
						{onlinePeerCount === 0
							? 'Offline, will sync later'
							: onlinePeerCount === 1
								? 'Only you online'
								: isSyncing
									? `Syncing with ${others}`
									: `${others} online`}
					</Typography>
					{lastUpdated ? (
						<Typography
							variant="caption"
							color="textDisabled"
							className="ml-auto whitespace-nowrap"
						>
							Updated {formatRelativeDay(lastUpdated)}
							{dayjs(lastUpdated).isSame(dayjs(), 'year')
								? dayjs(lastUpdated).format(' HH:mm')
								: null}
						</Typography>
					) : null}
				</div>
			</Paper>

			<div
				ref={scrollContainerRef}
				className="flex flex-1 snap-x snap-mandatory overflow-x-auto"
				style={{ scrollSnapType: 'x mandatory' }}
			>
				{tabs.map(({ key, Panel }, i) => (
					<div
						key={key}
						ref={setPanelRef(i)}
						className="flex h-full min-w-full shrink-0 snap-start flex-col overflow-y-auto"
					>
						<Panel
							user={user}
							group={group}
							groupId={groupId}
							userGroupInfo={userGroupInfo}
						/>
					</div>
				))}
			</div>

			<Paper
				elevation={1}
				className="rounded-none"
				sx={{
					borderTop: 1,
					borderColor: 'divider',
				}}
			>
				<BottomNavigation
					showLabels
					value={activeTab}
					onChange={handleTabChange}
					sx={{ background: 'none' }}
				>
					{tabs.map(({ key, label, icon }) => (
						<BottomNavigationAction key={key} label={label} icon={icon} />
					))}
				</BottomNavigation>
			</Paper>
		</AuthenticatedLayout>
	);
}
