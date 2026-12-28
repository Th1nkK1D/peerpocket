import { Typography } from '@mui/material';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import * as z from 'zod';

import { GroupSharing } from '../../components/group/group-sharing';
import { PeerSyncStatus } from '../../components/group/peer-sync-status';
import { AuthenticatedLayout } from '../../components/layout/authenticated-layout';
import { LinkButton } from '../../components/ui/links';
import { useMuiForm } from '../../form/fields';
import { StepNavigations, StepperView, useStepper } from '../../form/stepper';
import {
	GROUP_STORE_PREFIX,
	type GroupStore,
	setupGroupStore,
} from '../../stores/group';
import { idHelper } from '../../utils/id';

export const Route = createFileRoute('/groups/create')({
	component: RouteComponent,
	loader: ({ context }) => context,
});

function RouteComponent() {
	const { user } = Route.useLoaderData();

	const { activeStep, setActiveStep, stepperProps } = useStepper([
		'Create',
		'Share',
	]);

	const id = useMemo(() => idHelper.generate(), []);
	const [createdGroup, setCreatedGroup] = useState<GroupStore | null>(null);

	const form = useMuiForm({
		defaultValues: {
			name: '',
		},
		validators: {
			onSubmit: z.object({
				name: z.string().nonempty(),
			}),
		},
		async onSubmit({ value: { name } }) {
			if (activeStep !== 0) return;

			const group = await setupGroupStore(
				idHelper.createStoreId(GROUP_STORE_PREFIX, id),
			);

			const hashedId = user.getValue('hashedId') as string;
			const joinedAt = Date.now();

			user.setRow('groups', id, {
				name,
				joinedAt,
			});

			group.setRow('members', hashedId, {
				name: user.getValue('name'),
				joinedAt,
			});

			setCreatedGroup(group);
			setActiveStep(activeStep + 1);
		},
	});

	return (
		<AuthenticatedLayout title="New Group">
			<StepperView {...stepperProps} className="p-3">
				{activeStep === 0 ? (
					<form
						className="flex flex-col gap-4"
						onSubmit={(e) => {
							e.preventDefault();
							form.handleSubmit();
						}}
					>
						<form.AppField name="name">
							{(field) => <field.TextField label="Group name" />}
						</form.AppField>
						<StepNavigations>
							<form.AppForm>
								<form.SubmitButton className="flex-1">
									Create Group
								</form.SubmitButton>
							</form.AppForm>
						</StepNavigations>
					</form>
				) : (
					<>
						<p className="text-center">
							<strong>Your group has been created!</strong>
						</p>
						<GroupSharing id={id} name={form.state.values.name}>
							{createdGroup ? (
								<PeerSyncStatus
									group={createdGroup}
									aloneLabel="Waiting for friends to join"
								/>
							) : null}
						</GroupSharing>
						<Typography
							variant="caption"
							color="textSecondary"
							className="text-center"
						>
							You can also invite people later from the Members tab.
						</Typography>
						<StepNavigations>
							<LinkButton to="/groups" replace>
								Return home
							</LinkButton>
							<LinkButton
								variant="contained"
								to="/groups/$groupId"
								params={{ groupId: id }}
								// A preloaded store would miss what syncs while this step is open
								preload={false}
								replace
							>
								Go to the group
							</LinkButton>
						</StepNavigations>
					</>
				)}
			</StepperView>
		</AuthenticatedLayout>
	);
}
