import 'package:flutter/material.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../app/app_theme.dart';

class SettingsVoicePage extends StatefulWidget {
  const SettingsVoicePage({super.key});

  @override
  State<SettingsVoicePage> createState() => _SettingsVoicePageState();
}

class _SettingsVoicePageState extends State<SettingsVoicePage> {
  static const _languages = <String, String>{
    'en-US': 'English (US)',
    'en-GB': 'English (UK)',
    'hi-IN': 'Hindi',
    'es-ES': 'Spanish',
    'fr-FR': 'French',
    'de-DE': 'German',
    'ja-JP': 'Japanese',
  };

  final FlutterTts _tts = FlutterTts();
  String _language = 'en-US';
  double _rate = 0.48;
  double _pitch = 1;
  bool _loading = true;
  bool _testing = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final preferences = await SharedPreferences.getInstance();
      _language = preferences.getString('settings.voice.language') ?? _language;
      _rate = preferences.getDouble('settings.voice.rate') ?? _rate;
      _pitch = preferences.getDouble('settings.voice.pitch') ?? _pitch;
    } on Exception catch (error) {
      _error = 'Could not load voice settings: $error';
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _saveString(String key, String value) async {
    final oldValue = _language;
    setState(() {
      _language = value;
      _error = null;
    });
    try {
      final preferences = await SharedPreferences.getInstance();
      final saved = await preferences.setString(key, value);
      if (!saved) throw StateError('Preference could not be saved.');
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          _language = oldValue;
          _error = 'Could not save voice setting: $error';
        });
      }
    }
  }

  Future<void> _saveDouble(String key, double value) async {
    final oldRate = _rate;
    final oldPitch = _pitch;
    setState(() {
      if (key.endsWith('.rate')) _rate = value;
      if (key.endsWith('.pitch')) _pitch = value;
      _error = null;
    });
    try {
      final preferences = await SharedPreferences.getInstance();
      final saved = await preferences.setDouble(key, value);
      if (!saved) throw StateError('Preference could not be saved.');
    } on Exception catch (error) {
      if (mounted) {
        setState(() {
          _rate = oldRate;
          _pitch = oldPitch;
          _error = 'Could not save voice setting: $error';
        });
      }
    }
  }

  Future<void> _testVoice() async {
    setState(() {
      _testing = true;
      _error = null;
    });
    try {
      await _tts.setLanguage(_language);
      await _tts.setSpeechRate(_rate);
      await _tts.setPitch(_pitch);
      await _tts.speak('Hello, this is a Plume voice test.');
    } on Exception catch (error) {
      if (mounted) setState(() => _error = 'Text-to-speech failed: $error');
    } finally {
      if (mounted) setState(() => _testing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return Center(
        child: CircularProgressIndicator(color: PlumeColors.of(context).accent),
      );
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
      children: [
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: PlumeColors.of(context).panel,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: PlumeColors.of(context).outline),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Android text-to-speech',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 5),
              Text(
                'Uses voices installed on this device. No ElevenLabs key or backend voice service is required.',
                style: TextStyle(
                  color: PlumeColors.of(context).muted,
                  fontSize: 12,
                  height: 1.45,
                ),
              ),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                initialValue: _languages.containsKey(_language)
                    ? _language
                    : 'en-US',
                decoration: const InputDecoration(labelText: 'Language'),
                items: [
                  for (final entry in _languages.entries)
                    DropdownMenuItem(
                      value: entry.key,
                      child: Text(entry.value),
                    ),
                ],
                onChanged: _testing
                    ? null
                    : (value) {
                        if (value != null) {
                          _saveString('settings.voice.language', value);
                        }
                      },
              ),
              const SizedBox(height: 18),
              _VoiceSlider(
                label: 'Speech rate',
                value: _rate,
                min: 0.25,
                max: 0.75,
                onChanged: _testing
                    ? null
                    : (value) => _saveDouble('settings.voice.rate', value),
              ),
              _VoiceSlider(
                label: 'Pitch',
                value: _pitch,
                min: 0.5,
                max: 2,
                onChanged: _testing
                    ? null
                    : (value) => _saveDouble('settings.voice.pitch', value),
              ),
              const SizedBox(height: 8),
              SizedBox(
                width: double.infinity,
                child: FilledButton.icon(
                  onPressed: _testing ? null : _testVoice,
                  icon: _testing
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.volume_up_outlined),
                  label: Text(_testing ? 'Speaking…' : 'Test voice'),
                ),
              ),
            ],
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: PlumeColors.of(context).errorBg,
              borderRadius: BorderRadius.circular(PlumeMetrics.radius),
              border: Border.all(color: PlumeColors.of(context).errorBorder),
            ),
            child: Text(
              _error!,
              style: TextStyle(
                color: PlumeColors.of(context).danger,
                fontSize: 12.5,
                height: 1.5,
                letterSpacing: -0.125,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _VoiceSlider extends StatelessWidget {
  const _VoiceSlider({
    required this.label,
    required this.value,
    required this.min,
    required this.max,
    required this.onChanged,
  });

  final String label;
  final double value;
  final double min;
  final double max;
  final ValueChanged<double>? onChanged;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(child: Text(label)),
            Text(
              value.toStringAsFixed(2),
              style: TextStyle(
                color: PlumeColors.of(context).muted,
                fontSize: 12,
              ),
            ),
          ],
        ),
        Slider(value: value, min: min, max: max, onChanged: onChanged),
      ],
    );
  }
}
