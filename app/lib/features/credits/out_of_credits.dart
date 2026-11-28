import 'package:flutter/material.dart';

import 'credits_screen.dart';

/// Told when a request is refused because the account has no credits left. Offers to top up.
Future<void> showOutOfCredits(BuildContext context) {
  return showDialog<void>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: const Text("You're out of credits"),
      content: const Text(
        'Top up to keep learning with Tutoria. Credits are added as soon as '
        'your payment is confirmed.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(dialog),
          child: const Text('Not now'),
        ),
        TextButton(
          onPressed: () {
            Navigator.pop(dialog);
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const CreditsScreen()));
          },
          child: const Text('Buy credits'),
        ),
      ],
    ),
  );
}
