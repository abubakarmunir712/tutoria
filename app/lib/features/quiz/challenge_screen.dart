import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/api_client.dart';
import '../../core/challenge.dart';
import '../../core/design/design.dart';
import '../../core/progress.dart';
import '../progress/reward_toast.dart';

const _letters = ['A', 'B', 'C', 'D'];

/// Tutoria Challenge: ten multiple-choice questions on a subject, answered one at a time with an
/// instant right/wrong and a short reason, then the score.
class ChallengeScreen extends StatefulWidget {
  const ChallengeScreen({
    super.key,
    required this.learnerId,
    required this.subject,
    this.topic,
  });

  final String learnerId;
  final String subject;

  /// Limit the questions to one topic (when started from a topic's chat).
  final String? topic;

  @override
  State<ChallengeScreen> createState() => _ChallengeScreenState();
}

class _ChallengeScreenState extends State<ChallengeScreen> {
  Challenge? _challenge;
  String? _loadError;
  int _index = 0;
  int? _picked;
  ChallengeOutcome? _outcome;
  ChallengeResult? _result;
  bool _sending = false;
  String? _sendError;

  /// The learner's answers so far, for the look-back at the end.
  final _answers = <ChallengeAnswered>[];

  @override
  void initState() {
    super.initState();
    _start();
  }

  Future<void> _start() async {
    setState(() {
      _loadError = null;
      _challenge = null;
      _result = null;
      _outcome = null;
      _picked = null;
      _answers.clear();
      _index = 0;
    });
    try {
      final challenge = await context.read<ApiClient>().startChallenge(
        learnerId: widget.learnerId,
        subject: widget.subject,
        topic: widget.topic,
      );
      if (!mounted) return;
      setState(() {
        _challenge = challenge;
        _answers.addAll(challenge.answered);
        _index = challenge.answered.length;
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _loadError = e.message);
    } catch (_) {
      if (mounted) {
        setState(() => _loadError = 'Could not start. Check your connection.');
      }
    }
  }

  Future<void> _choose(int option) async {
    final challenge = _challenge;
    if (challenge == null || _sending || _outcome != null) return;
    setState(() {
      _picked = option;
      _sending = true;
      _sendError = null;
    });
    try {
      final outcome = await context.read<ApiClient>().answerChallenge(
        challengeId: challenge.id,
        pick: option,
      );
      if (!mounted) return;
      setState(() {
        _outcome = outcome;
        _answers.add(
          ChallengeAnswered(
            pick: option,
            correct: outcome.correct,
            correctIndex: outcome.correctIndex,
            explanation: outcome.explanation,
          ),
        );
      });
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _picked = null;
          _sendError = e.message;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _picked = null;
          _sendError = 'Could not check that. Try again.';
        });
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  void _next() {
    final outcome = _outcome;
    if (outcome != null && outcome.finished && outcome.result != null) {
      final result = outcome.result!;
      setState(() => _result = result);
      unawaited(context.read<ProgressStore>().refresh(widget.learnerId));
      final award = result.award;
      if (award != null) {
        Future<void>.delayed(const Duration(milliseconds: 400), () {
          if (mounted) showAward(context, award);
        });
      }
      return;
    }
    setState(() {
      _index++;
      _picked = null;
      _outcome = null;
      _sendError = null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final challenge = _challenge;
    final title = 'Tutoria Challenge';

    if (_loadError != null || challenge == null) {
      return Scaffold(
        appBar: AppBar(title: Text(title)),
        body: Center(
          child: _loadError == null
              ? Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const CircularProgressIndicator(),
                    const SizedBox(height: TSpace.lg),
                    Text(
                      'Writing your ${widget.subject} challenge…',
                      style: TText.body.copyWith(color: TColors.muted),
                    ),
                  ],
                )
              : Padding(
                  padding: const EdgeInsets.all(TSpace.page),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        _loadError!,
                        textAlign: TextAlign.center,
                        style: TText.body.copyWith(color: TColors.muted),
                      ),
                      TextButton(
                        onPressed: _start,
                        child: const Text('Try again'),
                      ),
                    ],
                  ),
                ),
        ),
      );
    }

    final result = _result;
    if (result != null) {
      return _ChallengeResultView(
        challenge: challenge,
        result: result,
        answers: _answers,
        onAgain: _start,
        onDone: () => Navigator.of(context).pop(),
      );
    }

    final total = challenge.questions.length;
    final q = challenge.questions[_index];
    final style = SubjectStyle.of(widget.subject);
    final outcome = _outcome;

    return Scaffold(
      appBar: AppBar(title: Text('$title · ${widget.topic ?? widget.subject}')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            TSpace.page,
            TSpace.sm,
            TSpace.page,
            TSpace.xl,
          ),
          children: [
            Row(
              children: [
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(8),
                    child: LinearProgressIndicator(
                      value: (_index + (outcome != null ? 1 : 0)) / total,
                      minHeight: 10,
                      backgroundColor: style.tint,
                      color: style.accent,
                    ),
                  ),
                ),
                const SizedBox(width: TSpace.md),
                Text('${_index + 1} / $total', style: TText.smallBold),
              ],
            ),
            const SizedBox(height: TSpace.xl),
            Text(q.text, style: TText.title.copyWith(fontSize: 22)),
            const SizedBox(height: TSpace.xl),
            for (var i = 0; i < q.options.length; i++) ...[
              _OptionTile(
                letter: _letters[i],
                text: q.options[i],
                state: _stateOf(i, outcome),
                onTap: outcome == null && !_sending ? () => _choose(i) : null,
              ),
              const SizedBox(height: TSpace.md),
            ],
            if (_sendError != null)
              Text(
                _sendError!,
                style: TText.small.copyWith(color: TColors.danger),
              ),
            if (outcome != null) ...[
              const SizedBox(height: TSpace.sm),
              _ExplanationCard(outcome: outcome),
              const SizedBox(height: TSpace.lg),
              TButton(
                label: outcome.finished ? 'See my result' : 'Next question',
                icon: Icons.arrow_forward_rounded,
                iconAfter: true,
                onPressed: _next,
              ),
            ],
          ],
        ),
      ),
    );
  }

  _OptionState _stateOf(int i, ChallengeOutcome? outcome) {
    if (outcome == null) {
      return i == _picked ? _OptionState.chosen : _OptionState.idle;
    }
    if (i == outcome.correctIndex) return _OptionState.right;
    if (i == _picked) return _OptionState.wrong;
    return _OptionState.idle;
  }
}

enum _OptionState { idle, chosen, right, wrong }

class _OptionTile extends StatelessWidget {
  const _OptionTile({
    required this.letter,
    required this.text,
    required this.state,
    required this.onTap,
  });

  final String letter;
  final String text;
  final _OptionState state;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final (border, fill, ink) = switch (state) {
      _OptionState.right => (
        TColors.success,
        TColors.scienceTint,
        TColors.success,
      ),
      _OptionState.wrong => (
        TColors.danger,
        TColors.dangerTint,
        TColors.danger,
      ),
      _OptionState.chosen => (TColors.blue600, TColors.blue50, TColors.ink),
      _OptionState.idle => (TColors.blue100, Colors.white, TColors.ink),
    };
    return Semantics(
      button: true,
      label: 'Option $letter: $text',
      child: Material(
        color: fill,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(
              horizontal: TSpace.lg,
              vertical: TSpace.md,
            ),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: border, width: 2),
            ),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 16,
                  backgroundColor: Colors.black.withValues(alpha: 0.06),
                  child: Text(letter, style: TText.smallBold),
                ),
                const SizedBox(width: TSpace.md),
                Expanded(
                  child: Text(
                    text,
                    style: TText.bodyBold.copyWith(color: ink, fontSize: 16),
                  ),
                ),
                if (state == _OptionState.right)
                  const Icon(Icons.check_circle_rounded, color: TColors.success)
                else if (state == _OptionState.wrong)
                  const Icon(Icons.cancel_rounded, color: TColors.danger),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ExplanationCard extends StatelessWidget {
  const _ExplanationCard({required this.outcome});

  final ChallengeOutcome outcome;

  @override
  Widget build(BuildContext context) {
    final good = outcome.correct;
    return TCard(
      color: good ? TColors.scienceTint : TColors.socialTint,
      borderColor: Colors.transparent,
      shadow: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                good ? Icons.check_circle_rounded : Icons.lightbulb_rounded,
                color: good ? TColors.success : TColors.warning,
              ),
              const SizedBox(width: TSpace.sm),
              Text(
                good ? 'Correct!' : 'Not quite',
                style: TText.subheading.copyWith(color: TColors.ink),
              ),
            ],
          ),
          if (outcome.explanation.isNotEmpty) ...[
            const SizedBox(height: TSpace.sm),
            Text(outcome.explanation, style: TText.body),
          ],
        ],
      ),
    );
  }
}

class _ChallengeResultView extends StatelessWidget {
  const _ChallengeResultView({
    required this.challenge,
    required this.result,
    required this.answers,
    required this.onAgain,
    required this.onDone,
  });

  final Challenge challenge;
  final ChallengeResult result;
  final List<ChallengeAnswered> answers;
  final VoidCallback onAgain;
  final VoidCallback onDone;

  String get _headline {
    if (result.percent >= 90) return 'Brilliant work!';
    if (result.percent >= 70) return 'Great job!';
    if (result.percent >= 50) return 'Good effort!';
    return 'Keep practising!';
  }

  @override
  Widget build(BuildContext context) {
    final style = SubjectStyle.of(challenge.subject);
    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: const Text('Challenge done'),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(
            TSpace.page,
            TSpace.sm,
            TSpace.page,
            TSpace.xl,
          ),
          children: [
            TCard(
              color: style.tint,
              borderColor: Colors.transparent,
              shadow: false,
              child: Column(
                children: [
                  Text(_headline, style: TText.title.copyWith(fontSize: 24)),
                  const SizedBox(height: TSpace.lg),
                  Text(
                    '${result.score} / ${result.total}',
                    style: TText.display.copyWith(fontSize: 44),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${challenge.topic ?? challenge.subject} challenge',
                    style: TText.body.copyWith(color: TColors.muted),
                  ),
                  if (result.xp > 0) ...[
                    const SizedBox(height: TSpace.md),
                    Pill(
                      text: '+${result.xp} XP',
                      background: Colors.white,
                      foreground: style.accent,
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: TSpace.lg),
            TButton(label: 'Try another challenge', onPressed: onAgain),
            const SizedBox(height: TSpace.md),
            TButton(
              label: 'Back to the tutor',
              style: TButtonStyle.outline,
              onPressed: onDone,
            ),
            const SizedBox(height: TSpace.xl),
            Text('Look back', style: TText.heading),
            const SizedBox(height: TSpace.md),
            for (var i = 0; i < challenge.questions.length; i++)
              if (i < answers.length) ...[
                _ReviewTile(
                  question: challenge.questions[i],
                  answer: answers[i],
                ),
                const SizedBox(height: TSpace.md),
              ],
          ],
        ),
      ),
    );
  }
}

class _ReviewTile extends StatelessWidget {
  const _ReviewTile({required this.question, required this.answer});

  final ChallengeQuestion question;
  final ChallengeAnswered answer;

  @override
  Widget build(BuildContext context) {
    String option(int i) =>
        i >= 0 && i < question.options.length ? question.options[i] : '';
    return TCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  question.text,
                  style: TText.bodyBold.copyWith(color: TColors.ink),
                ),
              ),
              const SizedBox(width: TSpace.sm),
              Icon(
                answer.correct
                    ? Icons.check_circle_rounded
                    : Icons.cancel_rounded,
                color: answer.correct ? TColors.success : TColors.danger,
              ),
            ],
          ),
          if (!answer.correct) ...[
            const SizedBox(height: TSpace.sm),
            Text(
              'You said: ${option(answer.pick)}',
              style: TText.small.copyWith(color: TColors.muted),
            ),
          ],
          const SizedBox(height: 4),
          Text(
            'Answer: ${option(answer.correctIndex)}',
            style: TText.smallBold.copyWith(color: TColors.ink),
          ),
          if (answer.explanation.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(answer.explanation, style: TText.small),
          ],
        ],
      ),
    );
  }
}
