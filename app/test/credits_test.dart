// Credits: the balance and packs on the Credits screen, buying through the payment page and
// waiting for confirmation, the Profile entry, and what a child sees when they run out.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tutoria/core/api_client.dart';
import 'package:tutoria/core/credits.dart';
import 'package:tutoria/features/chat/chat_screen.dart';
import 'package:tutoria/features/credits/credits_screen.dart';
import 'package:tutoria/features/profile/profile_screen.dart';

import 'support/harness.dart';

void main() {
  setUpAll(loadFonts);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 6; i++) {
      await t.pump(const Duration(milliseconds: 300));
    }
  }

  test('credits are shown whole when many and with a decimal when few', () {
    expect(formatCredits(1250.4), '1,250');
    expect(formatCredits(86.2), '86');
    expect(formatCredits(9.46), '9.5');
    expect(formatCredits(0), '0.0');
    expect(formatGhs(60), 'GHS 60.00');
  });

  test('an entry is described by what it was for', () {
    CreditEntry e(String type, {String? kind, String? note}) => CreditEntry(
      type: type,
      credits: 1,
      kind: kind,
      note: note,
      createdAt: DateTime(2026),
    );
    expect(e('USAGE', kind: 'ASK').label, 'Tutor question');
    expect(e('USAGE', kind: 'ASK_IMAGE').label, 'Homework photo');
    expect(e('USAGE', kind: 'GRADE').label, 'Quiz marking');
    expect(e('SIGNUP_BONUS').label, 'Welcome credits');
    expect(e('REDEMPTION', note: 'Code ABCD-1234').label, 'Code ABCD-1234');
    expect(e('PURCHASE', note: 'Popular pack').label, 'Popular pack');
  });

  testWidgets('the screen shows the balance, the packs and the usage', (
    t,
  ) async {
    final api = FakeApi(me: parentMe)
      ..credits = CreditSummary(
        balance: 86.4,
        enforced: true,
        usage: const UsageTotals(
          requests: 42,
          inputTokens: 91000,
          outputTokens: 12500,
          cachedTokens: 40000,
          credits: 13.6,
        ),
        history: [
          CreditEntry(
            type: 'USAGE',
            kind: 'ASK',
            credits: -0.4,
            createdAt: DateTime.now(),
          ),
          CreditEntry(
            type: 'PURCHASE',
            note: 'Popular pack',
            credits: 550,
            createdAt: DateTime.now(),
          ),
        ],
      );
    await pumpApp(t, const CreditsScreen(), api: api);
    await settle(t);

    expect(find.text('86'), findsOneWidget);
    expect(find.text('100 credits'), findsOneWidget);
    expect(find.text('550 credits'), findsOneWidget);
    expect(find.text('+10% bonus'), findsOneWidget);
    expect(find.text('GHS 12.00'), findsOneWidget);
    expect(find.text('GHS 60.00'), findsOneWidget);
    // usage as the AI providers counted it (further down, past the redeem card)
    await t.dragUntilVisible(
      find.text('Tutor question'),
      find.byType(Scrollable).first,
      const Offset(0, -200),
    );
    expect(find.text('42'), findsOneWidget);
    expect(find.text('91.0K'), findsOneWidget);
    expect(find.text('12.5K'), findsOneWidget);
    expect(find.text('40.0K'), findsOneWidget);
    expect(find.text('Tutor question'), findsOneWidget);
    expect(find.text('+550'), findsOneWidget);
    expect(find.text('-0.4'), findsOneWidget);
  });

  testWidgets('a code is redeemed for credits and the balance moves', (
    t,
  ) async {
    final api = FakeApi(me: parentMe)
      ..credits = const CreditSummary(balance: 10, enforced: true);
    await pumpApp(t, const CreditsScreen(), api: api);
    await settle(t);
    expect(find.text('10'), findsWidgets);

    await t.enterText(find.byType(TextField).first, 'welcome-2026');
    await t.tap(find.text('Redeem'));
    await settle(t);

    expect(api.redeemed, ['welcome-2026']);
    expect(find.text('25 credits added'), findsOneWidget);
    expect(find.text('35'), findsWidgets);
  });

  testWidgets('a code the server refuses says why and adds nothing', (t) async {
    final api = FakeApi(me: parentMe)
      ..credits = const CreditSummary(balance: 10, enforced: true)
      ..redeemError = ApiException(400, 'This code has already been used.');
    await pumpApp(t, const CreditsScreen(), api: api);
    await settle(t);

    await t.enterText(find.byType(TextField).first, 'USED-0001');
    await t.tap(find.text('Redeem'));
    await settle(t);

    expect(find.text('This code has already been used.'), findsOneWidget);
    expect(find.textContaining('credits added'), findsNothing);
  });

  testWidgets(
    'buying opens the payment page and credits arrive once confirmed',
    (t) async {
      final api = FakeApi(me: parentMe)
        ..credits = const CreditSummary(balance: 0, enforced: true)
        ..paymentChecks = [
          const PaymentState(status: 'PENDING', credits: 550),
          const PaymentState(status: 'PAID', credits: 550),
        ];
      final opened = <Uri>[];
      await pumpApp(
        t,
        CreditsScreen(
          openUrl: (u) async {
            opened.add(u);
            return true;
          },
        ),
        api: api,
      );
      await settle(t);
      expect(
        find.text('Top up to keep asking Tutoria questions.'),
        findsOneWidget,
      );

      await t.tap(find.text('GHS 60.00'));
      await settle(t);
      expect(api.checkouts, ['p2']);
      expect(opened.single.host, 'checkout-test.theteller.net');
      expect(find.textContaining('Waiting for your payment'), findsOneWidget);

      // the money has not arrived yet, so the balance has not moved
      api.credits = const CreditSummary(balance: 550, enforced: true);
      await t.pump(const Duration(seconds: 4)); // first check: still pending
      expect(find.textContaining('Waiting for your payment'), findsOneWidget);

      await t.pump(const Duration(seconds: 4)); // second check: paid
      await settle(t);
      expect(find.textContaining('Waiting for your payment'), findsNothing);
      expect(find.text('550'), findsOneWidget); // the new balance
      expect(find.textContaining('550 credits added'), findsOneWidget);
      expect(api.paymentPolls, 2);
    },
  );

  testWidgets('a failed payment says nothing was charged', (t) async {
    final api = FakeApi(me: parentMe)
      ..paymentChecks = [const PaymentState(status: 'FAILED', credits: 100)];
    await pumpApp(t, CreditsScreen(openUrl: (_) async => true), api: api);
    await settle(t);
    await t.tap(find.text('GHS 12.00'));
    await settle(t);
    await t.pump(const Duration(seconds: 4));
    await settle(t);
    expect(find.textContaining('did not go through'), findsOneWidget);
    expect(find.textContaining('Waiting for your payment'), findsNothing);
  });

  testWidgets('if the payment page cannot open, nothing is left waiting', (
    t,
  ) async {
    final api = FakeApi(me: parentMe);
    await pumpApp(t, CreditsScreen(openUrl: (_) async => false), api: api);
    await settle(t);
    await t.tap(find.text('GHS 12.00'));
    await settle(t);
    expect(
      find.textContaining('Could not open the payment page'),
      findsOneWidget,
    );
    expect(find.textContaining('Waiting for your payment'), findsNothing);
  });

  testWidgets('when payments are not set up, no buy buttons appear', (t) async {
    final api = FakeApi(me: parentMe)
      ..packList = const PackList(paymentsEnabled: false, packs: []);
    await pumpApp(t, const CreditsScreen(), api: api);
    await settle(t);
    expect(find.textContaining('not available yet'), findsOneWidget);
    expect(find.textContaining('GHS'), findsNothing);
  });

  testWidgets('Profile hides credits while the server only measures them', (
    t,
  ) async {
    final api = FakeApi(me: parentMe)
      ..credits = const CreditSummary(balance: 50, enforced: false);
    await pumpApp(t, const ProfileScreen(), api: api);
    await settle(t);
    expect(find.textContaining('left · tap to top up'), findsNothing);
  });

  testWidgets('Profile shows the balance once credits are charged', (t) async {
    final api = FakeApi(me: parentMe)
      ..credits = const CreditSummary(balance: 50, enforced: true);
    await pumpApp(t, const ProfileScreen(), api: api);
    await settle(t);
    expect(find.text('Credits'), findsOneWidget);
    expect(find.text('50 left · tap to top up'), findsOneWidget);

    await t.tap(find.text('Credits'));
    await settle(t);
    expect(find.text('Buy credits'), findsOneWidget);
  });

  testWidgets('a tutor answer updates the balance', (t) async {
    final api = FakeApi(me: studentMe)
      ..credits = const CreditSummary(balance: 80, enforced: true)
      ..balanceAfterAsk = 79.2;
    await pumpApp(
      t,
      const ChatScreen(grade: 'B4', subject: 'Mathematics', learnerId: 'l-ama'),
      api: api,
      me: studentMe,
    );
    final store = t.element(find.byType(ChatScreen)).read<CreditsStore>();
    await store.refresh('u-student');
    expect(store.summary!.balance, 80);

    await t.tap(find.text('Help me with my homework'));
    await settle(t);
    expect(store.summary!.balance, 79.2);
  });

  testWidgets('running out of credits explains and offers to top up', (
    t,
  ) async {
    final api = FakeApi(me: studentMe)
      ..askError = ApiException(
        402,
        "You're out of credits. Top up to keep learning with Tutoria.",
        code: 'OUT_OF_CREDITS',
      );
    await pumpApp(
      t,
      const ChatScreen(grade: 'B4', subject: 'Mathematics', learnerId: 'l-ama'),
      api: api,
      me: studentMe,
    );
    await t.tap(find.text('Help me with my homework'));
    await settle(t);

    expect(find.text("You're out of credits"), findsOneWidget); // the dialog
    expect(
      find.textContaining('Error:'),
      findsNothing,
    ); // not shown as a raw error

    await t.tap(find.text('Buy credits'));
    await settle(t);
    expect(find.text('Your credits'), findsOneWidget); // the Credits screen
  });
}
