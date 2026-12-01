import 'package:flutter/material.dart';

import 'delete_account_dialog.dart';

import 'package:provider/provider.dart';

import '../../core/credits.dart';
import '../../core/photos.dart';
import '../../core/design/design.dart';
import '../../core/models.dart';
import '../auth/auth_state.dart';
import '../credits/credits_screen.dart';
import '../onboarding/learner_details_screen.dart';

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final me = auth.me!;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            TSpace.page,
            TSpace.lg,
            TSpace.page,
            TSpace.xl,
          ),
          children: [
            Text('Profile', style: TText.title),
            const SizedBox(height: TSpace.lg),
            TCard(
              child: Row(
                children: [
                  Avatar(name: me.fullName, size: 64),
                  const SizedBox(width: TSpace.lg),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(me.fullName, style: TText.subheading),
                        const SizedBox(height: 2),
                        Text(
                          me.email,
                          style: TText.small,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(me.phone, style: TText.small),
                        const SizedBox(height: 6),
                        Pill(
                          text: me.isParent
                              ? 'Parent account'
                              : 'Student account',
                          icon: me.isParent
                              ? Icons.family_restroom_rounded
                              : Icons.backpack_rounded,
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            _CreditsCard(owner: me.id),
            const SizedBox(height: TSpace.xl),
            Text(
              me.isParent ? 'Your children' : 'My learning',
              style: TText.heading,
            ),
            const SizedBox(height: TSpace.md),
            for (final learner in me.learners) ...[
              _LearnerRow(learner: learner),
              const SizedBox(height: TSpace.md),
            ],
            if (me.isParent)
              TButton(
                label: 'Add a child',
                icon: Icons.add_rounded,
                style: TButtonStyle.soft,
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => const LearnerDetailsScreen(),
                  ),
                ),
              ),
            const SizedBox(height: TSpace.xl),
            TButton(
              label: 'Log out',
              icon: Icons.logout_rounded,
              style: TButtonStyle.outline,
              onPressed: () => context.read<AuthState>().logout(),
            ),
            const SizedBox(height: TSpace.sm),
            Center(
              child: TextButton(
                onPressed: () => confirmDeleteAccount(context),
                child: Text(
                  'Delete my account',
                  style: TText.small.copyWith(color: TColors.danger),
                ),
              ),
            ),
            const SizedBox(height: TSpace.sm),
            Center(child: Text('Tutoria', style: TText.caption)),
          ],
        ),
      ),
    );
  }
}

class _LearnerRow extends StatelessWidget {
  const _LearnerRow({required this.learner});

  final Learner learner;

  @override
  Widget build(BuildContext context) {
    return TCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              LearnerAvatar(
                learnerId: learner.id,
                name: learner.name,
                size: 48,
              ),
              const SizedBox(width: TSpace.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      learner.name,
                      style: TText.bodyBold.copyWith(color: TColors.ink),
                    ),
                    Text(
                      [
                        learner.classLabel,
                        if (learner.schoolType != null)
                          schoolTypeText(learner.schoolType!),
                      ].join(' · '),
                      style: TText.small,
                    ),
                  ],
                ),
              ),
              TextButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => LearnerDetailsScreen(existing: learner),
                  ),
                ),
                child: const Text('Edit'),
              ),
            ],
          ),
          if (learner.subjects.isNotEmpty) ...[
            const SizedBox(height: TSpace.md),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final s in learner.subjects)
                  Pill(
                    text: SubjectStyle.shortName(s.name),
                    background: SubjectStyle.of(s.name).tint,
                    foreground: SubjectStyle.of(s.name).accent,
                  ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

String schoolTypeText(String code) => switch (code) {
  'PRIVATE' => 'Private school',
  'PUBLIC' => 'Public school',
  _ => code,
};

/// The account's credit balance, with the way to add more and to see recent activity.
class _CreditsCard extends StatefulWidget {
  const _CreditsCard({required this.owner});

  final String owner;

  @override
  State<_CreditsCard> createState() => _CreditsCardState();
}

class _CreditsCardState extends State<_CreditsCard> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) context.read<CreditsStore>().refresh(widget.owner);
    });
  }

  @override
  Widget build(BuildContext context) {
    final summary = context.watch<CreditsStore>().summary;
    if (summary == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: TSpace.md),
      child: TCard(
        onTap: () =>
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const CreditsScreen())),
        child: Row(
          children: [
            const IconBadge(
              icon: Icons.bolt_rounded,
              color: TColors.yellowDeep,
              size: 44,
            ),
            const SizedBox(width: TSpace.md),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Credits', style: TText.subheading),
                  Text(
                    summary.enforced
                        ? '${formatCredits(summary.balance)} left · tap to top up'
                        : '${formatCredits(summary.balance)} credits · tap to add more',
                    style: TText.small,
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right_rounded, color: TColors.ink),
          ],
        ),
      ),
    );
  }
}
