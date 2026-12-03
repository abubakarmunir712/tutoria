// Tutoria Challenge: multiple-choice questions one by one, with an instant right/wrong and the
// reason, then the score and a look back.
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:tutoria/features/chat/chat_screen.dart';
import 'package:tutoria/features/quiz/challenge_screen.dart';

import 'support/harness.dart';

void main() {
  setUpAll(loadFonts);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  Future<void> settle(WidgetTester t) async {
    for (var i = 0; i < 6; i++) {
      await t.pump(const Duration(milliseconds: 300));
    }
  }

  testWidgets(
    'questions come one at a time, each with feedback, then a score',
    (t) async {
      final api = FakeApi(me: studentMe);
      await pumpApp(
        t,
        const ChallengeScreen(learnerId: 'l-ama', subject: 'Mathematics'),
        api: api,
        me: studentMe,
      );
      await settle(t);

      expect(find.text('What is 2 + 2?'), findsOneWidget);
      expect(find.text('1 / 2'), findsOneWidget);
      expect(find.text('Next question'), findsNothing);

      await t.tap(find.text('4'));
      await settle(t);
      expect(find.text('Correct!'), findsOneWidget);
      expect(find.text('Add them together.'), findsOneWidget);

      await t.tap(find.text('Next question'));
      await settle(t);
      expect(find.text('What is 3 + 3?'), findsOneWidget);
      expect(find.text('2 / 2'), findsOneWidget);

      await t.tap(find.text('5'));
      await settle(t);
      expect(find.text('Not quite'), findsOneWidget);
      expect(find.text('See my result'), findsOneWidget);

      await t.tap(find.text('See my result'));
      await settle(t);
      expect(find.text('1 / 2'), findsOneWidget);
      expect(find.text('+11 XP'), findsOneWidget);
      expect(find.text('Look back'), findsOneWidget);
      expect(find.text('Try another challenge'), findsOneWidget);
      expect(api.picks, [1, 0]);
    },
  );

  testWidgets('the tutor start screen opens the challenge', (t) async {
    await pumpApp(
      t,
      const ChatScreen(grade: 'B5', subject: 'Mathematics', learnerId: 'l-ama'),
      me: studentMe,
    );
    await settle(t);

    await t.tap(find.text('Tutoria Challenge'));
    await settle(t);

    expect(find.text('What is 2 + 2?'), findsOneWidget);
  });
}
