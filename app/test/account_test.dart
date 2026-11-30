// Deleting an account from Profile: the password is asked for, a wrong one is explained, a right
// one deletes and signs out.
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tutoria/core/api_client.dart';
import 'package:tutoria/features/auth/auth_state.dart';
import 'package:tutoria/features/profile/profile_screen.dart';

import 'support/harness.dart';

void main() {
  setUpAll(loadFonts);
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 6; i++) {
      await t.pump(const Duration(milliseconds: 300));
    }
  }

  Future<void> openDialog(WidgetTester t) async {
    await t.dragUntilVisible(
      find.text('Delete my account'),
      find.byType(Scrollable).first,
      const Offset(0, -200),
    );
    await t.tap(find.text('Delete my account'));
    await settle(t);
  }

  testWidgets('a parent is told what goes, and keeping the account closes it', (
    t,
  ) async {
    final api = FakeApi(me: parentMe);
    await pumpApp(t, const ProfileScreen(), api: api);
    await settle(t);
    await openDialog(t);

    expect(find.text('Delete your account?'), findsOneWidget);
    expect(find.textContaining("children's profiles"), findsOneWidget);

    await t.tap(find.text('Keep my account'));
    await settle(t);
    expect(find.text('Delete your account?'), findsNothing);
    expect(api.deletions, isEmpty);
  });

  testWidgets('the password is required, and a wrong one is explained', (
    t,
  ) async {
    final api = FakeApi(me: parentMe)
      ..deleteError = ApiException(401, 'Invalid credentials');
    await pumpApp(t, const ProfileScreen(), api: api);
    await settle(t);
    await openDialog(t);

    await t.tap(find.text('Delete'));
    await settle(t);
    expect(find.text('Enter your password to confirm.'), findsOneWidget);
    expect(api.deletions, isEmpty);

    await t.enterText(find.byType(TextField), 'wrong-pass-1');
    await t.tap(find.text('Delete'));
    await settle(t);
    expect(find.text('That password is not right.'), findsOneWidget);
    expect(find.text('Delete your account?'), findsOneWidget);
  });

  testWidgets('the right password deletes the account and signs out', (
    t,
  ) async {
    final api = FakeApi(me: studentMe);
    // The real app swaps to the welcome screen when signed out; stand in for that here.
    await pumpApp(
      t,
      Consumer<AuthState>(
        builder: (_, auth, _) =>
            auth.me == null ? const Text('signed out') : const ProfileScreen(),
      ),
      api: api,
      me: studentMe,
    );
    await settle(t);
    await openDialog(t);
    expect(find.textContaining('all your progress'), findsOneWidget);

    await t.enterText(find.byType(TextField), 'correct-horse-9');
    await t.tap(find.text('Delete'));
    await settle(t);

    expect(api.deletions, [(studentMe.email, 'correct-horse-9')]);
    expect(find.text('signed out'), findsOneWidget);
  });
}
