import 'progress.dart';

/// One multiple-choice question of a Tutoria Challenge. The right option is not here: the server
/// reveals it only after the learner answers.
class ChallengeQuestion {
  const ChallengeQuestion({required this.text, required this.options});

  factory ChallengeQuestion.fromJson(Map<String, dynamic> json) =>
      ChallengeQuestion(
        text: json['question'] as String? ?? '',
        options: ((json['options'] as List?) ?? const [])
            .map((o) => o.toString())
            .toList(),
      );

  final String text;
  final List<String> options;
}

/// A question the learner has already answered, with the key.
class ChallengeAnswered {
  const ChallengeAnswered({
    required this.pick,
    required this.correct,
    required this.correctIndex,
    required this.explanation,
  });

  factory ChallengeAnswered.fromJson(Map<String, dynamic> json) =>
      ChallengeAnswered(
        pick: json['pick'] as int? ?? 0,
        correct: json['correct'] as bool? ?? false,
        correctIndex: json['correctIndex'] as int? ?? 0,
        explanation: json['explanation'] as String? ?? '',
      );

  final int pick;
  final bool correct;
  final int correctIndex;
  final String explanation;
}

class Challenge {
  const Challenge({
    required this.id,
    required this.subject,
    required this.questions,
    this.topic,
    this.answered = const [],
  });

  factory Challenge.fromJson(Map<String, dynamic> json) => Challenge(
    id: json['id'] as String,
    subject: json['subject'] as String? ?? '',
    topic: json['topic'] as String?,
    questions: ((json['questions'] as List?) ?? const [])
        .map((q) => ChallengeQuestion.fromJson(q as Map<String, dynamic>))
        .toList(),
    answered: ((json['review'] as List?) ?? const [])
        .map((r) => ChallengeAnswered.fromJson(r as Map<String, dynamic>))
        .toList(),
  );

  final String id;
  final String subject;
  final String? topic;
  final List<ChallengeQuestion> questions;

  /// The questions already answered (when an unfinished challenge is picked up again).
  final List<ChallengeAnswered> answered;
}

/// How a finished challenge went.
class ChallengeResult {
  const ChallengeResult({
    required this.score,
    required this.total,
    required this.xp,
    this.award,
  });

  factory ChallengeResult.fromJson(Map<String, dynamic> json) =>
      ChallengeResult(
        score: json['score'] as int? ?? 0,
        total: json['total'] as int? ?? 0,
        xp: json['xp'] as int? ?? 0,
        award: json['progress'] is Map<String, dynamic>
            ? Award.fromJson(json['progress'] as Map<String, dynamic>)
            : null,
      );

  final int score;
  final int total;
  final int xp;
  final Award? award;

  int get percent => total == 0 ? 0 : (score * 100 / total).round();
}

/// The reply to one answer: whether it was right, which option was, and why.
class ChallengeOutcome {
  const ChallengeOutcome({
    required this.correct,
    required this.correctIndex,
    required this.explanation,
    required this.finished,
    this.result,
  });

  factory ChallengeOutcome.fromJson(Map<String, dynamic> json) =>
      ChallengeOutcome(
        correct: json['correct'] as bool? ?? false,
        correctIndex: json['correctIndex'] as int? ?? 0,
        explanation: json['explanation'] as String? ?? '',
        finished: json['finished'] as bool? ?? false,
        result: json['result'] is Map<String, dynamic>
            ? ChallengeResult.fromJson(json['result'] as Map<String, dynamic>)
            : null,
      );

  final bool correct;
  final int correctIndex;
  final String explanation;
  final bool finished;
  final ChallengeResult? result;
}
