import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart' show MediaType;
import 'package:image_picker/image_picker.dart' show XFile;

import 'api_config.dart';
import 'challenge.dart';
import 'conversations.dart';
import 'credits.dart';
import 'leaderboard.dart';
import 'models.dart';
import 'progress.dart';
import 'quiz.dart';
import 'secure_storage.dart';

/// The type to send a photo or recording as: what the picker said, else judged by the name.
MediaType _mediaType(String? declared, String name) {
  if (declared != null && declared.contains('/')) {
    return MediaType.parse(declared);
  }
  final ext = name.contains('.') ? name.split('.').last.toLowerCase() : '';
  return switch (ext) {
    'png' => MediaType('image', 'png'),
    'webp' => MediaType('image', 'webp'),
    'heic' => MediaType('image', 'heic'),
    'm4a' || 'mp4' || 'aac' => MediaType('audio', 'mp4'),
    'webm' => MediaType('audio', 'webm'),
    'wav' => MediaType('audio', 'wav'),
    'mp3' => MediaType('audio', 'mpeg'),
    'ogg' => MediaType('audio', 'ogg'),
    _ => MediaType('image', 'jpeg'),
  };
}

class ChatCitation {
  ChatCitation({
    required this.indicatorCode,
    required this.strand,
    required this.substrand,
    required this.images,
  });

  factory ChatCitation.fromJson(Map<String, dynamic> json) => ChatCitation(
    indicatorCode: json['indicator_code'] as String,
    strand: json['strand'] as String,
    substrand: json['substrand'] as String,
    images: (json['images'] as List).cast<String>(),
  );

  final String indicatorCode;
  final String strand;
  final String substrand;
  final List<String> images;
}

class ChatResponse {
  ChatResponse({
    required this.answer,
    required this.citations,
    this.award,
    this.conversationId,
    this.balance,
  });

  factory ChatResponse.fromJson(Map<String, dynamic> json) => ChatResponse(
    answer: json['answer'] as String,
    citations: (json['citations'] as List)
        .map((c) => ChatCitation.fromJson(c as Map<String, dynamic>))
        .toList(),
    award: json['progress'] is Map<String, dynamic>
        ? Award.fromJson(json['progress'] as Map<String, dynamic>)
        : null,
    conversationId: json['conversationId'] as String?,
    balance: json['credits'] is Map<String, dynamic>
        ? ((json['credits'] as Map<String, dynamic>)['balance'] as num?)
              ?.toDouble()
        : null,
  );

  final String answer;
  final List<ChatCitation> citations;

  /// What the question earned the learner, when the server was told who asked.
  final Award? award;

  /// Credits left after this answer, when the server is charging credits.
  final double? balance;

  /// The saved conversation this exchange went into, when the server was told who asked.
  final String? conversationId;
}

class ApiException implements Exception {
  ApiException(this.statusCode, this.message, {this.code});
  final int statusCode;
  final String message;

  /// A machine-readable reason the server gave, such as OUT_OF_CREDITS.
  final String? code;

  bool get outOfCredits => code == 'OUT_OF_CREDITS';

  @override
  String toString() => 'ApiException($statusCode): $message';
}

class ApiClient {
  ApiClient({http.Client? client}) : _client = client ?? http.Client();
  final http.Client _client;

  /// Called when the session can no longer be renewed (the refresh token was refused), so the
  /// app can send the user back to sign in.
  void Function()? onSessionExpired;

  Uri _uri(String path, [Map<String, String>? query]) =>
      Uri.parse('$apiBaseUrl$path').replace(queryParameters: query);

  dynamic _decodeBody(http.Response res) {
    final body = res.body.isEmpty ? 'null' : res.body;
    final decoded = jsonDecode(body);
    if (res.statusCode >= 400) {
      final message = decoded is Map ? decoded['message'] : null;
      throw ApiException(
        res.statusCode,
        (message is List ? message.join(', ') : message)?.toString() ??
            'Request failed',
        code: decoded is Map ? decoded['code']?.toString() : null,
      );
    }
    return decoded;
  }

  Future<Map<String, dynamic>> _decode(http.Response res) async =>
      (_decodeBody(res) ?? <String, dynamic>{}) as Map<String, dynamic>;

  /// Sends a request with the access token, and if the server says the token has expired (they
  /// last 15 minutes) renews it once with the refresh token and tries again.
  Future<http.Response> _authed(
    Future<http.Response> Function(String token) send,
  ) async {
    final storage = SecureStorage.instance;
    var res = await send(await storage.accessToken ?? '');
    if (res.statusCode == 401 && await _refreshSession()) {
      res = await send(await storage.accessToken ?? '');
    }
    if (res.statusCode == 401) onSessionExpired?.call();
    return res;
  }

  Future<bool> _refreshSession() async {
    final refresh = await SecureStorage.instance.refreshToken;
    if (refresh == null) return false;
    try {
      final res = await _client.post(
        _uri('/auth/refresh'),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'refreshToken': refresh}),
      );
      if (res.statusCode >= 400) return false;
      final tokens = jsonDecode(res.body) as Map<String, dynamic>;
      await SecureStorage.instance.saveTokens(
        accessToken: tokens['accessToken'] as String,
        refreshToken: tokens['refreshToken'] as String,
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  Map<String, String> _json(String token) => {
    'Authorization': 'Bearer $token',
    'Content-Type': 'application/json',
  };

  // --- Accounts

  Future<Map<String, dynamic>> signup({
    required String fullName,
    required String email,
    required String phone,
    required String password,
    required UserRole role,
  }) async {
    final res = await _client.post(
      _uri('/auth/signup'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'fullName': fullName,
        'email': email,
        'phone': phone,
        'password': password,
        'role': role.api,
        // The sign-up screen only goes ahead once the person has accepted.
        'acceptTerms': true,
      }),
    );
    return _decode(res);
  }

  /// Deletes the account and everything in it. The password is the proof it is really them.
  Future<void> deleteAccount({
    required String identifier,
    required String password,
  }) async {
    final res = await _client.post(
      _uri('/auth/delete-account'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'identifier': identifier, 'password': password}),
    );
    await _decode(res);
  }

  Future<Map<String, dynamic>> login({
    required String identifier,
    required String password,
  }) async {
    final res = await _client.post(
      _uri('/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'identifier': identifier, 'password': password}),
    );
    return _decode(res);
  }

  /// The signed-in user and their learners (a parent's children, or a student's own profile).
  Future<Me> getMe() async {
    final res = await _authed(
      (t) => _client.get(_uri('/me'), headers: _json(t)),
    );
    return Me.fromJson(await _decode(res));
  }

  /// Subjects taught in a class's phase.
  Future<List<Subject>> listSubjects({required String grade}) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/me/subjects', {'grade': grade}),
        headers: _json(t),
      ),
    );
    return (_decodeBody(res) as List)
        .map((s) => Subject.fromJson(s as Map<String, dynamic>))
        .toList();
  }

  Future<Learner> createLearner({
    required String name,
    required String grade,
    String? schoolType,
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/me/students'),
        headers: _json(t),
        body: jsonEncode({
          'name': name,
          'grade': grade,
          'schoolType': ?schoolType,
        }),
      ),
    );
    return Learner.fromJson(await _decode(res));
  }

  Future<Learner> updateLearner(
    String id, {
    String? name,
    String? grade,
    String? schoolType,
  }) async {
    final res = await _authed(
      (t) => _client.patch(
        _uri('/me/students/$id'),
        headers: _json(t),
        body: jsonEncode({
          'name': ?name,
          'grade': ?grade,
          'schoolType': ?schoolType,
        }),
      ),
    );
    return Learner.fromJson(await _decode(res));
  }

  Future<void> deleteLearner(String id) async {
    final res = await _authed(
      (t) => _client.delete(_uri('/me/students/$id'), headers: _json(t)),
    );
    _decodeBody(res);
  }

  Future<Learner> setSubjects(String learnerId, List<String> subjectIds) async {
    final res = await _authed(
      (t) => _client.put(
        _uri('/me/students/$learnerId/subjects'),
        headers: _json(t),
        body: jsonEncode({'subjectIds': subjectIds}),
      ),
    );
    return Learner.fromJson(await _decode(res));
  }

  // --- Progress

  /// How one learner is doing: XP, level, streak, the week, subjects and badges.
  Future<Progress> getProgress(String learnerId) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/me/students/$learnerId/progress'),
        headers: _json(t),
      ),
    );
    return Progress.fromJson(await _decode(res));
  }

  /// Every learner on the account with their progress (a parent's whole family at once).
  Future<List<ChildProgress>> getAllProgress() async {
    final res = await _authed(
      (t) => _client.get(_uri('/me/progress'), headers: _json(t)),
    );
    return (_decodeBody(res) as List)
        .map((c) => ChildProgress.fromJson(c as Map<String, dynamic>))
        .toList();
  }

  // --- Practice: quizzes, quick checks, assignments and mastery

  // --- Leaderboard

  Future<Leaderboard> leaderboard(String learnerId) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/me/students/$learnerId/leaderboard'),
        headers: _json(t),
      ),
    );
    return Leaderboard.fromJson(await _decode(res));
  }

  /// Show or hide the learner on their class board.
  Future<void> setLeaderboardVisible(String learnerId, bool visible) async {
    final res = await _authed(
      (t) => _client.put(
        _uri('/me/students/$learnerId/leaderboard'),
        headers: _json(t),
        body: jsonEncode({'visible': visible}),
      ),
    );
    _decodeBody(res);
  }

  // --- Saved conversations

  /// A learner's saved tutor chats, newest first.
  Future<List<ConversationSummary>> conversations(
    String learnerId, {
    String? subject,
  }) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/me/students/$learnerId/conversations', {'subject': ?subject}),
        headers: _json(t),
      ),
    );
    final body = _decodeBody(res);
    return (body as List)
        .map((c) => ConversationSummary.fromJson(c as Map<String, dynamic>))
        .toList();
  }

  Future<SavedConversation> conversation(String learnerId, String id) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/me/students/$learnerId/conversations/$id'),
        headers: _json(t),
      ),
    );
    return SavedConversation.fromJson(await _decode(res));
  }

  Future<void> deleteConversation(String learnerId, String id) async {
    final res = await _authed(
      (t) => _client.delete(
        _uri('/me/students/$learnerId/conversations/$id'),
        headers: _json(t),
      ),
    );
    _decodeBody(res);
  }

  /// The practice units for a learner's class in one subject, with how they are getting on.
  Future<PracticeList> practiceUnits({
    required String learnerId,
    required String subject,
  }) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/quiz/topics', {'studentId': learnerId, 'subject': subject}),
        headers: _json(t),
      ),
    );
    return PracticeList.fromJson(await _decode(res));
  }

  /// Mastery across every subject for one learner.
  Future<MasteryOverview> masteryOverview(String learnerId) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/quiz/overview', {'studentId': learnerId}),
        headers: _json(t),
      ),
    );
    return MasteryOverview.fromJson(
      (_decodeBody(res) as List).first as Map<String, dynamic>,
    );
  }

  /// Start a quiz (or the shorter quick check), or pick up the one left unfinished.
  Future<QuizAttempt> startQuiz({
    required String learnerId,
    required String topicId,
    required bool check,
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/quiz/attempts'),
        headers: _json(t),
        body: jsonEncode({
          'studentId': learnerId,
          'topicId': topicId,
          'mode': check ? 'CHECK' : 'QUIZ',
        }),
      ),
    );
    return QuizAttempt.fromJson(await _decode(res));
  }

  /// Start a Tutoria Challenge (ten multiple-choice questions), or pick up the unfinished one.
  Future<Challenge> startChallenge({
    required String learnerId,
    required String subject,
    String? topic,
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/challenge'),
        headers: _json(t),
        body: jsonEncode({
          'studentId': learnerId,
          'subject': subject,
          'topic': ?topic,
        }),
      ),
    );
    return Challenge.fromJson(await _decode(res));
  }

  Future<ChallengeOutcome> answerChallenge({
    required String challengeId,
    required int pick,
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/challenge/$challengeId/answer'),
        headers: _json(t),
        body: jsonEncode({'pick': pick}),
      ),
    );
    return ChallengeOutcome.fromJson(await _decode(res));
  }

  Future<AnswerOutcome> answerQuestion({
    required String attemptId,
    required String questionId,
    required String answer,
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/quiz/attempts/$attemptId/answer'),
        headers: _json(t),
        body: jsonEncode({'questionId': questionId, 'answer': answer}),
      ),
    );
    return AnswerOutcome.fromJson(await _decode(res));
  }

  Future<AssignmentInfo> getAssignment({
    required String learnerId,
    required String topicId,
  }) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/quiz/topics/$topicId/assignment', {'studentId': learnerId}),
        headers: _json(t),
      ),
    );
    return AssignmentInfo.fromJson(await _decode(res));
  }

  Future<AssignmentOutcome> submitAssignment({
    required String learnerId,
    required String topicId,
    required String response,
    String reflection = '',
  }) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/quiz/topics/$topicId/assignment'),
        headers: _json(t),
        body: jsonEncode({
          'studentId': learnerId,
          'response': response,
          'reflection': reflection,
        }),
      ),
    );
    return AssignmentOutcome.fromJson(await _decode(res));
  }

  // --- Credits and payments

  Future<CreditSummary> creditSummary() async {
    final res = await _authed(
      (t) => _client.get(_uri('/billing/credits'), headers: _json(t)),
    );
    return CreditSummary.fromJson(await _decode(res));
  }

  Future<PackList> creditPacks() async {
    final res = await _authed(
      (t) => _client.get(_uri('/billing/packs'), headers: _json(t)),
    );
    return PackList.fromJson(await _decode(res));
  }

  /// Starts buying [packId]; open the returned link to pay, then watch [payment].
  Future<Checkout> startCheckout(String packId) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/billing/checkout'),
        headers: _json(t),
        body: jsonEncode({'packId': packId}),
      ),
    );
    return Checkout.fromJson(await _decode(res));
  }

  /// Turns a redeem code into credits. Throws an [ApiException] saying why when it can't.
  Future<RedeemResult> redeemCode(String code) async {
    final res = await _authed(
      (t) => _client.post(
        _uri('/billing/redeem'),
        headers: _json(t),
        body: jsonEncode({'code': code}),
      ),
    );
    return RedeemResult.fromJson(await _decode(res));
  }

  /// Where a purchase stands. The server confirms with the payment provider before saying PAID.
  Future<PaymentState> payment(String paymentId) async {
    final res = await _authed(
      (t) =>
          _client.get(_uri('/billing/payments/$paymentId'), headers: _json(t)),
    );
    return PaymentState.fromJson(await _decode(res));
  }

  // --- Curriculum and tutoring

  /// The curriculum's strands and topics for a class and subject, in curriculum order.
  Future<List<CurriculumStrand>> topics({
    required String grade,
    required String subject,
  }) async {
    final res = await _authed(
      (t) => _client.get(
        _uri('/curriculum/topics', {'grade': grade, 'subject': subject}),
        headers: _json(t),
      ),
    );
    final body = await _decode(res);
    return (body['strands'] as List)
        .map((s) => CurriculumStrand.fromJson(s as Map<String, dynamic>))
        .toList();
  }

  /// [learnerId] says who is asking, so the question earns them XP and counts toward their
  /// streak; [spoken] marks a question the child said aloud.
  Future<ChatResponse> askQuestion({
    required String question,
    String? grade,
    String? subject,
    List<Map<String, String>>? history,
    String? learnerId,
    String? topic,
    String? conversationId,
    bool spoken = false,
  }) async {
    final res = await _authed(
      (token) => _client.post(
        _uri('/chat/ask'),
        headers: _json(token),
        body: jsonEncode({
          'question': question,
          'grade': grade,
          'subject': subject,
          'history': history ?? [],
          'studentId': ?learnerId,
          'topic': ?topic,
          'conversationId': ?conversationId,
          if (spoken) 'via': 'voice',
        }),
      ),
    );
    return ChatResponse.fromJson(await _decode(res));
  }

  /// A picked photo or recording as a form part. Read from bytes, not a path, because the web
  /// has no file paths.
  Future<http.MultipartFile> _filePart(String field, XFile file) async {
    final name = file.name.isEmpty ? field : file.name;
    return http.MultipartFile.fromBytes(
      field,
      await file.readAsBytes(),
      filename: name,
      contentType: _mediaType(file.mimeType, name),
    );
  }

  Future<ChatResponse> askWithImage({
    required XFile image,
    String? grade,
    String? subject,
    List<Map<String, String>>? history,
    String? learnerId,
    String? topic,
    String? conversationId,
  }) async {
    final res = await _authed((token) async {
      // A multipart request can only be sent once, so each attempt builds its own.
      final request = http.MultipartRequest('POST', _uri('/chat/ask-image'))
        ..headers['Authorization'] = 'Bearer $token'
        ..files.add(await _filePart('image', image));
      if (grade != null) request.fields['grade'] = grade;
      if (subject != null) request.fields['subject'] = subject;
      if (learnerId != null) request.fields['studentId'] = learnerId;
      if (topic != null) request.fields['topic'] = topic;
      if (conversationId != null) {
        request.fields['conversationId'] = conversationId;
      }
      // Multipart forms carry strings only, so prior turns go as a JSON string.
      if (history != null && history.isNotEmpty) {
        request.fields['history'] = jsonEncode(history);
      }
      return http.Response.fromStream(await _client.send(request));
    });
    return ChatResponse.fromJson(await _decode(res));
  }

  /// A spoken question as text. The caller shows it and sends it like a typed message.
  Future<String> transcribeAudio(XFile audio, {String? learnerId}) async {
    final res = await _authed((token) async {
      final request = http.MultipartRequest('POST', _uri('/chat/transcribe'))
        ..headers['Authorization'] = 'Bearer $token'
        ..files.add(await _filePart('audio', audio));
      if (learnerId != null) request.fields['studentId'] = learnerId;
      return http.Response.fromStream(await _client.send(request));
    });
    final body = await _decode(res);
    return (body['text'] as String? ?? '').trim();
  }

  /// A tutor reply as spoken audio (WAV).
  Future<Uint8List> speak(String text, {String? learnerId}) async {
    final res = await _authed(
      (token) => _client.post(
        _uri('/chat/speak'),
        headers: _json(token),
        body: jsonEncode({'text': text, 'studentId': ?learnerId}),
      ),
    );
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw ApiException(res.statusCode, 'Could not read the answer aloud.');
    }
    return res.bodyBytes;
  }
}
