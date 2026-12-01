import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:image_picker/image_picker.dart' show XFile;
import 'package:record/record.dart';

/// Microphone and speaker, kept behind an interface so screens can be tested without a device.
abstract class VoiceService {
  /// Starts recording a spoken question. False if the microphone permission was refused.
  Future<bool> startRecording();

  /// Stops and returns the recording, or null if nothing was recorded.
  Future<XFile?> stopRecording();

  /// Plays a tutor reply. Completes when playback ends or is stopped.
  Future<void> play(Uint8List audio, {String mimeType = 'audio/wav'});

  Future<void> stopPlayback();

  void dispose();
}

class DeviceVoiceService implements VoiceService {
  final _recorder = AudioRecorder();
  final _player = AudioPlayer();

  @override
  Future<bool> startRecording() async {
    if (!await _recorder.hasPermission()) return false;
    await _player.stop();
    // Speech only needs 16 kHz mono; it keeps the upload small on mobile data. Browsers cannot
    // record AAC, so the web version records WebM (Opus) in memory instead of to a file.
    final path = kIsWeb
        ? ''
        : '${Directory.systemTemp.path}/question-${DateTime.now().millisecondsSinceEpoch}.m4a';
    await _recorder.start(
      RecordConfig(
        encoder: kIsWeb ? AudioEncoder.opus : AudioEncoder.aacLc,
        sampleRate: 16000,
        numChannels: 1,
      ),
      path: path,
    );
    return true;
  }

  @override
  Future<XFile?> stopRecording() async {
    final path = await _recorder.stop();
    if (path == null || path.isEmpty) return null;
    if (kIsWeb) {
      return XFile(path, mimeType: 'audio/webm', name: 'question.webm');
    }
    final file = File(path);
    return await file.exists() ? XFile(path) : null;
  }

  @override
  Future<void> play(Uint8List audio, {String mimeType = 'audio/wav'}) async {
    await _player.stop();
    final done = _player.onPlayerComplete.first;
    await _player.play(BytesSource(audio, mimeType: mimeType));
    await done;
  }

  @override
  Future<void> stopPlayback() => _player.stop();

  @override
  void dispose() {
    unawaited(_recorder.dispose());
    unawaited(_player.dispose());
  }
}
