import 'package:flutter/material.dart';

import '../../app/app_theme.dart';
import '../../app/plume_logo.dart';

class ChatMessage {
  const ChatMessage({required this.role, required this.content});

  final String role;
  final String content;
}

class ChatPage extends StatefulWidget {
  const ChatPage({
    required this.messages,
    required this.isBusy,
    required this.error,
    this.modelName = 'Model',
    required this.onSend,
    super.key,
  });

  final List<ChatMessage> messages;
  final bool isBusy;
  final String? error;
  final String modelName;
  final ValueChanged<String> onSend;

  @override
  State<ChatPage> createState() => _ChatPageState();
}

class _ChatPageState extends State<ChatPage> {
  final _input = TextEditingController();
  final _scroll = ScrollController();

  @override
  void didUpdateWidget(covariant ChatPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.messages.length != widget.messages.length) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scroll.hasClients) {
          _scroll.animateTo(
            _scroll.position.maxScrollExtent,
            duration: const Duration(milliseconds: 220),
            curve: Curves.easeOut,
          );
        }
      });
    }
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _submit() {
    final text = _input.text;
    if (text.trim().isEmpty || widget.isBusy) return;
    _input.clear();
    widget.onSend(text);
  }

  @override
  Widget build(BuildContext context) {
    final hasMessages = widget.messages.isNotEmpty;
    final composer = _Composer(
      controller: _input,
      isBusy: widget.isBusy,
      onSubmit: _submit,
    );
    return Column(
      children: [
        Expanded(
          child: hasMessages
              ? Align(
                  alignment: Alignment.topCenter,
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 760),
                    child: ListView.builder(
                      controller: _scroll,
                      padding: const EdgeInsets.fromLTRB(20, 24, 20, 28),
                      itemCount:
                          widget.messages.length + (widget.isBusy ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (index == widget.messages.length) {
                          return const _ThinkingIndicator();
                        }
                        return _MessageBubble(message: widget.messages[index]);
                      },
                    ),
                  ),
                )
              : _WelcomeView(modelName: widget.modelName),
        ),
        if (widget.error != null) _ErrorBanner(message: widget.error!),
        composer,
      ],
    );
  }
}

class _WelcomeView extends StatelessWidget {
  const _WelcomeView({required this.modelName});

  final String modelName;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    final accent = Theme.of(context).colorScheme.primary;
    final modelLabel = modelName.contains('/')
        ? modelName.split('/').last
        : modelName;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(24, 32, 24, 32),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 600),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              PlumeFeatherLogo(size: 46, color: accent),
              const SizedBox(height: 24),
              Text(
                'What are we building?',
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: palette.text,
                  fontSize: 28,
                  height: 1.2,
                  letterSpacing: -0.9,
                  fontWeight: FontWeight.w400,
                ),
              ),
              const SizedBox(height: 26),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 17,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: palette.panel,
                  borderRadius: BorderRadius.circular(999),
                  border: Border.all(color: palette.outline),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: accent,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 9),
                    Flexible(
                      child: Text(
                        'Using $modelLabel',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: palette.muted, fontSize: 13),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Inline error strip — `--danger` tokens over `--bg-secondary`.
class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: PlumeColors.of(context).errorBg,
        borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        border: Border.all(color: PlumeColors.of(context).errorBorder),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.error_outline,
            size: 16,
            color: PlumeColors.of(context).danger,
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: PlumeColors.of(context).danger,
                fontSize: 12.5,
                height: 1.5,
                letterSpacing: -0.125,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Pinned chat composer with a roomy, rounded input surface.
class _Composer extends StatelessWidget {
  const _Composer({
    required this.controller,
    required this.isBusy,
    required this.onSubmit,
  });

  final TextEditingController controller;
  final bool isBusy;
  final VoidCallback onSubmit;

  @override
  Widget build(BuildContext context) {
    final accent = Theme.of(context).colorScheme.primary;
    final palette = PlumeColors.of(context);
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 14),
      child: Container(
        padding: const EdgeInsets.fromLTRB(10, 8, 8, 8),
        decoration: BoxDecoration(
          color: palette.composer,
          borderRadius: BorderRadius.circular(32),
          border: Border.all(color: palette.composerBorder),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.035),
              blurRadius: 16,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            _ComposerAction(
              tooltip: 'Add attachment',
              icon: Icons.add,
              background: palette.elevated,
              foreground: palette.text,
              onPressed: () {},
            ),
            const SizedBox(width: 8),
            Expanded(
              child: TextField(
                controller: controller,
                minLines: 1,
                maxLines: 4,
                textInputAction: TextInputAction.send,
                onSubmitted: (_) => onSubmit(),
                cursorColor: accent,
                style: TextStyle(
                  fontSize: 15,
                  height: 1.45,
                  color: palette.text,
                ),
                decoration: InputDecoration(
                  hintText: 'Ask Plume Code...',
                  filled: false,
                  border: InputBorder.none,
                  enabledBorder: InputBorder.none,
                  focusedBorder: InputBorder.none,
                  errorBorder: InputBorder.none,
                  focusedErrorBorder: InputBorder.none,
                  hintStyle: TextStyle(
                    color: palette.placeholder,
                    fontSize: 15,
                  ),
                  contentPadding: const EdgeInsets.symmetric(vertical: 9),
                ),
              ),
            ),
            _ComposerAction(
              tooltip: 'Voice input',
              icon: Icons.mic_none,
              background: palette.elevated,
              foreground: palette.muted,
              onPressed: () {},
            ),
            const SizedBox(width: 7),
            ValueListenableBuilder<TextEditingValue>(
              valueListenable: controller,
              builder: (context, value, _) {
                final ready = value.text.trim().isNotEmpty;
                return SizedBox(
                  width: 46,
                  height: 46,
                  child: Material(
                    color: ready ? palette.sendReady : palette.sendDisabled,
                    shape: const CircleBorder(),
                    child: InkWell(
                      onTap: isBusy || !ready ? null : onSubmit,
                      customBorder: const CircleBorder(),
                      child: Center(
                        child: isBusy
                            ? SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 1.6,
                                  color: palette.muted,
                                ),
                              )
                            : Icon(
                                Icons.arrow_upward,
                                size: 21,
                                color: ready
                                    ? palette.sendReadyForeground
                                    : palette.sendDisabledForeground,
                              ),
                      ),
                    ),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _ComposerAction extends StatelessWidget {
  const _ComposerAction({
    required this.tooltip,
    required this.icon,
    required this.background,
    required this.foreground,
    required this.onPressed,
  });

  final String tooltip;
  final IconData icon;
  final Color background;
  final Color foreground;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    return IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      icon: Icon(icon, size: 21),
      style: IconButton.styleFrom(
        backgroundColor: background,
        foregroundColor: foreground,
        fixedSize: const Size(44, 44),
        padding: EdgeInsets.zero,
        shape: const CircleBorder(),
      ),
    );
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.message});

  final ChatMessage message;

  @override
  Widget build(BuildContext context) {
    final isUser = message.role == 'user';
    final palette = PlumeColors.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 22),
      child: Align(
        alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: isUser ? 620 : 760),
          child: isUser
              ? Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 12,
                  ),
                  decoration: BoxDecoration(
                    color: palette.elevated,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: SelectableText(
                    message.content,
                    style: TextStyle(
                      fontSize: 14,
                      height: 1.65,
                      color: palette.text,
                    ),
                  ),
                )
              : SelectableText(
                  message.content,
                  style: TextStyle(
                    fontSize: 14,
                    height: 1.75,
                    color: palette.text,
                  ),
                ),
        ),
      ),
    );
  }
}

class _ThinkingIndicator extends StatelessWidget {
  const _ThinkingIndicator();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.only(bottom: 18),
      child: Row(
        children: [
          SizedBox(
            width: 17,
            height: 17,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: PlumeColors.of(context).muted,
            ),
          ),
          const SizedBox(width: 10),
          Text(
            'Thinking',
            style: TextStyle(
              color: PlumeColors.of(context).subtle,
              fontSize: 12.5,
            ),
          ),
        ],
      ),
    );
  }
}
