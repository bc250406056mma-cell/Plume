import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'app/app_theme.dart';
import 'app/plume_logo.dart';
import 'core/api_service.dart';
import 'features/automations/automations_page.dart';
import 'features/browser/browser_page.dart';
import 'features/chat/chat_page.dart';
import 'features/customize/customize_page.dart';
import 'features/git/git_page.dart';
import 'features/settings/model_settings_page.dart';
import 'features/settings/settings_page.dart';
import 'features/shell/side_nav.dart';
import 'features/terminal/terminal_page.dart';
import 'features/workspace/workspace_page.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const PlumeApp());
}

const _screens = <String>[
  'Chat',
  'Files',
  'Source Control',
  'Automations',
  'Customize',
  'Terminal',
  'Browser',
  'Settings',
];

class PlumeApp extends StatefulWidget {
  const PlumeApp({super.key});

  @override
  State<PlumeApp> createState() => _PlumeAppState();
}

class _PlumeAppState extends State<PlumeApp> {
  late final ApiService _api;
  late final ProviderKeyStore _keyStore;
  int _tab = 0;
  Color _accent = const Color(0xFFD97757);
  ThemeMode _themeMode = ThemeMode.light;
  bool _busy = false;
  String? _error;
  String _providerId = aiProviders.first.id;
  String _model = aiProviders.first.models.first;
  List<ChatMessage> _messages = [];
  final List<SideNavHistory> _history = [];

  /// Section requested from the side nav profile menu (`null` = settings menu).
  String? _settingsSection;
  int _settingsRequest = 0;

  @override
  void initState() {
    super.initState();
    _api = ApiService();
    _keyStore = ProviderKeyStore();
    _restoreSettings();
  }

  Future<void> _restoreSettings() async {
    final prefs = await SharedPreferences.getInstance();
    _api.backendToken = await _keyStore.readBackendToken();
    final savedAccent = prefs.getInt('accentColor');
    if (savedAccent != null) _accent = Color(savedAccent);
    final savedTheme = prefs.getString('themeMode');
    if (savedTheme == 'dark') {
      _themeMode = ThemeMode.dark;
    } else if (savedTheme == 'system') {
      _themeMode = ThemeMode.system;
    } else if (savedTheme == 'light') {
      _themeMode = ThemeMode.light;
    }
    final providerId = prefs.getString('aiProvider') ?? _providerId;
    AiProvider? provider;
    for (final item in aiProviders) {
      if (item.id == providerId) {
        provider = item;
        break;
      }
    }

    if (provider != null) {
      _providerId = provider.id;
      final savedModel = prefs.getString('aiModel');
      _model = provider.models.contains(savedModel)
          ? savedModel!
          : provider.models.first;
    }
    if (mounted) setState(() {});
  }

  Future<void> _send(String text) async {
    final prompt = text.trim();
    if (prompt.isEmpty || _busy) return;
    setState(() {
      _error = null;
      _busy = true;
      _messages = [..._messages, ChatMessage(role: 'user', content: prompt)];
    });
    try {
      final key = await _keyStore.read(_providerId);
      if (key == null || key.isEmpty) {
        final provider = aiProviders.firstWhere(
          (item) => item.id == _providerId,
        );
        throw ApiException(
          'Add your ${provider.name} API key in Settings first.',
        );
      }
      final answer = await _api.sendMessage(
        [
          for (final message in _messages)
            {'role': message.role, 'content': message.content},
        ],
        providerId: _providerId,
        model: _model,
        apiKey: key,
      );
      if (!mounted) return;
      setState(() {
        _messages = [
          ..._messages,
          ChatMessage(role: 'assistant', content: answer),
        ];
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } catch (error) {
      if (mounted) setState(() => _error = 'Request failed: $error');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _saveAiChoice(String providerId, String model) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('aiProvider', providerId);
    await prefs.setString('aiModel', model);
    if (mounted) {
      setState(() {
        _providerId = providerId;
        _model = model;
      });
    }
  }

  Future<void> _saveAccent(Color accent) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt('accentColor', accent.toARGB32());
    if (mounted) setState(() => _accent = accent);
  }

  Future<void> _saveThemeMode(ThemeMode mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('themeMode', mode.name);
    if (mounted) setState(() => _themeMode = mode);
  }

  /// Archives the live conversation into the sidebar history list, then
  /// starts a fresh one. `save: false` is the temporary-chat path — it drops
  /// the transcript instead of recording it.
  void _newChat({bool save = true}) {
    setState(() {
      if (save && _messages.isNotEmpty) {
        _history.insert(0, _archiveCurrent());
      }
      _messages = [];
      _error = null;
      _tab = 0;
    });
  }

  SideNavHistory _archiveCurrent() {
    final firstUser = _messages.firstWhere(
      (message) => message.role == 'user',
      orElse: () => _messages.first,
    );
    var title = firstUser.content.trim().replaceAll(RegExp(r'\s+'), ' ');
    if (title.length > 32) title = '${title.substring(0, 32)}…';
    return SideNavHistory(
      title: title.isEmpty ? 'New Chat' : title,
      messages: List.of(_messages),
    );
  }

  void _selectHistory(int index) {
    setState(() {
      final entry = _history.removeAt(index);
      if (_messages.isNotEmpty) _history.insert(0, _archiveCurrent());
      _messages = List.of(entry.messages);
      _error = null;
      _tab = 0;
    });
  }

  /// Drawer shortcut: jump to Settings and open one section directly.
  void _openSettingsSection(String sectionId) {
    setState(() {
      _tab = 7;
      _settingsSection = sectionId;
      _settingsRequest++;
    });
  }

  int get _bottomNavigationIndex {
    if (_tab == 0) return 0;
    if (_tab == 1) return 1;
    if (_tab == 2) return 2;
    return 3;
  }

  void _selectBottomNavigation(int index) {
    const tabs = [0, 1, 2];
    setState(() => _tab = tabs[index]);
  }

  @override
  Widget build(BuildContext context) {
    final accent = _accent;
    return MaterialApp(
      title: 'Plume Code',
      debugShowCheckedModeBanner: false,
      theme: PlumeTheme.light(accent),
      darkTheme: PlumeTheme.dark(accent),
      themeMode: _themeMode,
      // `home` sits below MaterialApp in the tree, but the closure above
      // captures this build context — one level too high for Theme.of to
      // see the palette extension. Builder re-enters below MaterialApp.
      home: Builder(
        builder: (context) => Scaffold(
          drawer: Drawer(
            width: MediaQuery.sizeOf(context).width * 0.9,
            backgroundColor: PlumeColors.of(context).panel,
            child: SafeArea(
              child: SideNav(
                accent: accent,
                currentTab: _tab,
                history: _history,
                onSelectTab: (index) => setState(() => _tab = index),
                onNewChat: _newChat,
                onOpenSection: _openSettingsSection,
                onSelectHistory: _selectHistory,
              ),
            ),
          ),
          bottomNavigationBar: _tab == 7
              ? null
              : Builder(
                  builder: (navContext) => NavigationBar(
                    selectedIndex: _bottomNavigationIndex,
                    labelBehavior:
                        NavigationDestinationLabelBehavior.alwaysHide,
                    onDestinationSelected: (index) {
                      if (index == 3) {
                        Scaffold.of(navContext).openDrawer();
                      } else {
                        _selectBottomNavigation(index);
                      }
                    },
                    destinations: const [
                      NavigationDestination(
                        icon: Icon(Icons.chat_bubble_outline),
                        selectedIcon: Icon(Icons.chat_bubble),
                        label: 'Chat',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.folder_outlined),
                        selectedIcon: Icon(Icons.folder),
                        label: 'Files',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.code_outlined),
                        selectedIcon: Icon(Icons.code),
                        label: 'Code',
                      ),
                      NavigationDestination(
                        icon: Icon(Icons.grid_view_outlined),
                        selectedIcon: Icon(Icons.grid_view),
                        label: 'More',
                      ),
                    ],
                  ),
                ),
          appBar: AppBar(
            toolbarHeight: _tab == 0 || _tab == 7 ? 64 : 46,
            backgroundColor: _tab == 0
                ? PlumeColors.of(context).canvas
                : PlumeColors.of(context).panel,
            shape: _tab == 0 || _tab == 7
                ? const RoundedRectangleBorder(
                    side: BorderSide(color: Colors.transparent),
                  )
                : null,
            title: _tab == 0 || _tab == 7
                ? _tab == 7
                      ? Text(
                          'Settings',
                          style: TextStyle(
                            color: PlumeColors.of(context).text,
                            fontSize: 20,
                            fontWeight: FontWeight.w600,
                          ),
                        )
                      : null
                : Row(
                    children: [
                      Container(
                        width: 26,
                        height: 26,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(6),
                          boxShadow: accentGlow(accent),
                        ),
                        child: PlumeFeatherLogo(size: 15, color: accent),
                      ),
                      const SizedBox(width: 10),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            _screens[_tab],
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w500,
                              letterSpacing: -0.135,
                              height: 1.3,
                              color: PlumeColors.of(context).text,
                            ),
                          ),
                          Text(
                            'AI coding workspace',
                            style: TextStyle(
                              color: PlumeColors.of(context).subtle,
                              fontSize: 10.5,
                              fontWeight: FontWeight.w400,
                              height: 1.3,
                              letterSpacing: 0.105,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
            leadingWidth: 72,
            leading: Builder(
              builder: (context) => IconButton(
                tooltip: 'Open navigation',
                onPressed: () => Scaffold.of(context).openDrawer(),
                icon: const Icon(Icons.menu),
                style: IconButton.styleFrom(
                  backgroundColor: PlumeColors.of(context).panel,
                  foregroundColor: PlumeColors.of(context).text,
                  fixedSize: const Size(44, 44),
                  shape: const CircleBorder(),
                ),
              ),
            ),
            actions: [
              if (_tab == 0)
                _HeaderAction(
                  tooltip: 'Temporary chat',
                  icon: Icons.visibility_off_outlined,
                  onPressed: () => _newChat(save: false),
                )
              else if (_tab == 7)
                _HeaderAction(
                  tooltip: 'About Plume Code',
                  icon: Icons.info_outline,
                  onPressed: () => _openSettingsSection('about'),
                ),
            ],
          ),
          body: SafeArea(
            child: IndexedStack(
              index: _tab,
              children: [
                ChatPage(
                  messages: _messages,
                  isBusy: _busy,
                  error: _error,
                  modelName: _model,
                  onSend: _send,
                ),
                WorkspacePage(api: _api),
                GitPage(api: _api),
                AutomationsPage(
                  onRun: (prompt) {
                    setState(() => _tab = 0);
                    _send(prompt);
                  },
                ),
                CustomizePage(accent: _accent, onAccentChanged: _saveAccent),
                TerminalPage(api: _api),
                const BrowserPage(),
                ColoredBox(
                  color: PlumeColors.of(context).panel,
                  child: SettingsWorkspacePage(
                    api: _api,
                    onSettingsRestored: _restoreSettings,
                    requestedSection: _settingsSection,
                    requestSerial: _settingsRequest,
                    modelsPage: ModelConnectionSettingsPage(
                      api: _api,
                      keyStore: _keyStore,
                      providerId: _providerId,
                      model: _model,
                      accent: _accent,
                      onAiChoiceChanged: _saveAiChoice,
                      onAccentChanged: _saveAccent,
                    ),
                    accent: _accent,
                    onAccentChanged: _saveAccent,
                    themeMode: _themeMode,
                    onThemeModeChanged: _saveThemeMode,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _HeaderAction extends StatelessWidget {
  const _HeaderAction({
    required this.tooltip,
    required this.icon,
    required this.onPressed,
  });

  final String tooltip;
  final IconData icon;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final palette = PlumeColors.of(context);
    return Padding(
      padding: const EdgeInsets.only(right: 14),
      child: IconButton(
        tooltip: tooltip,
        onPressed: onPressed,
        icon: Icon(icon),
        style: IconButton.styleFrom(
          backgroundColor: palette.panel,
          foregroundColor: palette.text,
          fixedSize: const Size(44, 44),
          shape: const CircleBorder(),
        ),
      ),
    );
  }
}
