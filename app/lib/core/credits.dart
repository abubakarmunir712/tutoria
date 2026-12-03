import 'package:flutter/foundation.dart';

import 'api_client.dart';

/// "1,250", "86", "9.4": whole credits once there are many, a decimal when there are few.
String formatCredits(double v) {
  final n = v.abs();
  final text = n >= 100
      ? n.round().toString()
      : n.toStringAsFixed(n >= 10 ? 0 : 1);
  final grouped = text.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => ',',
  );
  return (v < 0 ? '-' : '') + grouped;
}

String formatGhs(double v) => 'GHS ${v.toStringAsFixed(2)}';

/// One movement of credits: a top-up, a welcome gift, or the cost of a request.
@immutable
class CreditEntry {
  const CreditEntry({
    required this.type,
    required this.credits,
    required this.createdAt,
    this.note,
    this.kind,
  });

  factory CreditEntry.fromJson(Map<String, dynamic> json) => CreditEntry(
    type: json['type'] as String,
    credits: (json['credits'] as num).toDouble(),
    note: json['note'] as String?,
    kind: json['kind'] as String?,
    createdAt: DateTime.parse(json['createdAt'] as String),
  );

  /// SIGNUP_BONUS, PURCHASE, REDEMPTION, USAGE, ADJUSTMENT or REFUND
  final String type;
  final double credits;
  final String? note;

  /// For USAGE: ASK, ASK_IMAGE, TRANSCRIBE, SPEAK, GRADE or CHALLENGE.
  final String? kind;
  final DateTime createdAt;

  String get label => switch (type) {
    'USAGE' => switch (kind) {
      'ASK' => 'Tutor question',
      'ASK_IMAGE' => 'Homework photo',
      'TRANSCRIBE' => 'Voice question',
      'SPEAK' => 'Spoken answer',
      'GRADE' => 'Quiz marking',
      'CHALLENGE' => 'Tutoria Challenge',
      _ => 'Tutoring',
    },
    'PURCHASE' => note ?? 'Credits bought',
    'SIGNUP_BONUS' => 'Welcome credits',
    'REDEMPTION' => note ?? 'Code redeemed',
    'REFUND' => note ?? 'Refund',
    _ => note ?? 'Credits added',
  };
}

/// What redeeming a code gave: the credits it was worth and the balance afterwards.
@immutable
class RedeemResult {
  const RedeemResult({required this.credits, required this.balance});

  factory RedeemResult.fromJson(Map<String, dynamic> json) => RedeemResult(
    credits: (json['credits'] as num).toDouble(),
    balance: (json['balance'] as num).toDouble(),
  );

  final double credits;
  final double balance;
}

/// What an account used over the last 30 days, as the AI providers counted it.
@immutable
class UsageTotals {
  const UsageTotals({
    this.requests = 0,
    this.inputTokens = 0,
    this.outputTokens = 0,
    this.cachedTokens = 0,
    this.credits = 0,
  });

  factory UsageTotals.fromJson(Map<String, dynamic> json) => UsageTotals(
    requests: (json['requests'] as num?)?.toInt() ?? 0,
    inputTokens: (json['inputTokens'] as num?)?.toInt() ?? 0,
    outputTokens: (json['outputTokens'] as num?)?.toInt() ?? 0,
    cachedTokens: (json['cachedTokens'] as num?)?.toInt() ?? 0,
    credits: (json['credits'] as num?)?.toDouble() ?? 0,
  );

  final int requests;
  final int inputTokens;
  final int outputTokens;
  final int cachedTokens;
  final double credits;
}

@immutable
class CreditSummary {
  const CreditSummary({
    required this.balance,
    required this.enforced,
    this.history = const [],
    this.usage = const UsageTotals(),
  });

  factory CreditSummary.fromJson(Map<String, dynamic> json) => CreditSummary(
    balance: (json['balance'] as num).toDouble(),
    enforced: json['enforced'] as bool? ?? false,
    history: ((json['history'] as List?) ?? const [])
        .map((e) => CreditEntry.fromJson(e as Map<String, dynamic>))
        .toList(),
    usage: json['usage30'] is Map<String, dynamic>
        ? UsageTotals.fromJson(json['usage30'] as Map<String, dynamic>)
        : const UsageTotals(),
  );

  final double balance;

  /// Whether requests are charged. While false, credits are only measured and nothing blocks.
  final bool enforced;
  final List<CreditEntry> history;
  final UsageTotals usage;

  CreditSummary withBalance(double b) => CreditSummary(
    balance: b,
    enforced: enforced,
    history: history,
    usage: usage,
  );
}

@immutable
class CreditPack {
  const CreditPack({
    required this.id,
    required this.name,
    required this.credits,
    required this.amountGhs,
    this.bonusPercent = 0,
  });

  factory CreditPack.fromJson(Map<String, dynamic> json) => CreditPack(
    id: json['id'] as String,
    name: json['name'] as String,
    credits: (json['credits'] as num).toDouble(),
    amountGhs: (json['amountGhs'] as num).toDouble(),
    bonusPercent: (json['bonusPercent'] as num?)?.toInt() ?? 0,
  );

  final String id;
  final String name;
  final double credits;
  final double amountGhs;
  final int bonusPercent;
}

@immutable
class PackList {
  const PackList({required this.paymentsEnabled, required this.packs});

  factory PackList.fromJson(Map<String, dynamic> json) => PackList(
    paymentsEnabled: json['paymentsEnabled'] as bool? ?? false,
    packs: ((json['packs'] as List?) ?? const [])
        .map((p) => CreditPack.fromJson(p as Map<String, dynamic>))
        .toList(),
  );

  final bool paymentsEnabled;
  final List<CreditPack> packs;
}

/// A started purchase: where to send the customer to pay, and the payment to watch.
@immutable
class Checkout {
  const Checkout({required this.paymentId, required this.checkoutUrl});

  factory Checkout.fromJson(Map<String, dynamic> json) => Checkout(
    paymentId: json['paymentId'] as String,
    checkoutUrl: json['checkoutUrl'] as String,
  );

  final String paymentId;
  final String checkoutUrl;
}

/// PENDING, PAID, FAILED or EXPIRED.
@immutable
class PaymentState {
  const PaymentState({required this.status, required this.credits});

  factory PaymentState.fromJson(Map<String, dynamic> json) => PaymentState(
    status: json['status'] as String,
    credits: (json['credits'] as num).toDouble(),
  );

  final String status;
  final double credits;
  bool get paid => status == 'PAID';
  bool get failed => status == 'FAILED' || status == 'EXPIRED';
}

/// The signed-in account's credits, kept fresh from tutor replies and top-ups.
class CreditsStore extends ChangeNotifier {
  CreditsStore({required this.api});

  final ApiClient api;
  CreditSummary? _summary;
  String? _owner;

  CreditSummary? get summary => _summary;

  /// True once the server says credits are charged. Nothing credit-related shows before that.
  bool get enforced => _summary?.enforced ?? false;

  /// Loads the balance for [owner]. A different account never sees the previous one's figure.
  Future<void> refresh(String owner) async {
    if (_owner != owner) {
      _owner = owner;
      _summary = null;
      notifyListeners();
    }
    try {
      final s = await api.creditSummary();
      if (_owner != owner) return;
      _summary = s;
      notifyListeners();
    } catch (_) {
      // Credits are secondary to learning: a failed refresh just leaves the last figure.
    }
  }

  /// The balance a tutor reply reported, so the figure moves as a child learns.
  void applyBalance(double? balance) {
    final s = _summary;
    if (balance == null || s == null) return;
    _summary = s.withBalance(balance);
    notifyListeners();
  }

  void clear() {
    _owner = null;
    _summary = null;
    notifyListeners();
  }
}
