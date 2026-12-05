import 'dart:math' as math;

import 'package:flutter/material.dart';

/// Design tokens re-skinned to the Claude (Anthropic) palette — warm cream
/// light surfaces (`#FAF9F5` / `#F5F4ED`), warm olive dark surfaces
/// (`#262624` / `#1F1E1D`), terracotta accent `#D97757`.
///
/// Raw values live here; widgets read them through [PlumePalette] so the
/// running app can switch modes without baking one mode's constants into
/// `const` expressions.
abstract final class PlumeColors {
  // ── Dark (Claude warm dark) ───────────────────────────────────────
  // Official Claude tokens (`color-background-*` / `color-text-*`) — warm
  // olive-tinted neutrals only, never cool blue-grays.
  static const canvas = Color(0xFF262624); // main surface
  static const panel = Color(0xFF1F1E1D); // sidebar / app bar
  static const elevated = Color(0xFF30302E); // raised / hover
  static const cardHover = Color(0xFF3D3D3A);
  static const input = Color(0xFF141413); // wells

  // Composer shell (.input-wrap).
  static const composer = Color(0xFF30302E);
  static const composerBorder = Color(0xFF4C4B47);
  static const composerFocusBorder = Color(0xFF6E6D66);

  static const outline = Color(0xFF3D3D3A);
  static const outlineStrong = Color(0xFF4C4B47);
  static const outlineHover = Color(0xFF6E6D66);

  static const text = Color(0xFFFAF9F5); // color-text-primary
  static const muted = Color(0xFFC2C0B6); // color-text-secondary
  static const subtle = Color(0xFF9C9A92); // color-text-tertiary

  static const accent = Color(0xFFD97757); // Claude terracotta (brand)
  static const accentForeground = Color(0xFF141413);
  static const accentHover = Color(0xFFC56345);

  static const green = Color(0xFF97C5A4); // --green / --success
  static const danger = Color(0xFFD79C9C); // --danger
  static const warning = Color(0xFFD5B17B); // --warning

  // Inline error banners (color-background-danger).
  static const errorBg = Color(0xFF602A28);
  static const errorBorder = Color(0xFF7E453F);

  // Pill badges (.settings-nav-badge / .set-beta-tag).
  static const betaBg = Color(0x1F3B82F6);
  static const betaBorder = Color(0x593B82F6);
  static const betaText = Color(0xFF3B82F6);

  // Composer send button (.send) — cream when ready, warm gray when not.
  static const sendReady = Color(0xFFE8E6DC);
  static const sendReadyForeground = Color(0xFF141413);
  static const sendDisabled = Color(0xFF3D3D3A);
  static const sendDisabledForeground = Color(0xFF9C9A92);

  // Chat avatars (.msg-avatar).
  static const avatarAssistant = Color(0xFF1F1E1D);
  static const avatarUser = Color(0xFF4C4B47);
  static const avatarUserText = Color(0xFFC2C0B6);

  static const placeholder = Color(0xFF87867F); // textarea::placeholder

  // ── Light (Claude ivory) ──────────────────────────────────────────
  // Claude's signature warm cream surfaces: `#FAF9F5` page, `#F5F4ED`
  // panels, cream borders, `#141413` ink.
  static const lightCanvas = Color(0xFFFAF9F5); // main surface
  static const lightPanel = Color(0xFFF5F4ED); // sidebar / app bar
  static const lightElevated = Color(0xFFF0EEE6); // hover / selected
  static const lightCardHover = Color(0xFFE8E6DC);
  static const lightInput = Color(0xFFFFFFFF); // wells

  static const lightOutline = Color(0xFFE8E6DC); // border cream / warm
  static const lightOutlineStrong = Color(0xFFD1CFC5); // ring warm

  static const lightText = Color(0xFF141413); // color-text-primary
  static const lightMuted = Color(0xFF5E5D59); // color-text-secondary
  static const lightSubtle = Color(0xFF87867F); // color-text-tertiary

  static const lightDanger = Color(0xFFC57A70); // --danger
  static const lightSuccess = Color(0xFF30A46C); // --success
  static const lightWarning = Color(0xFFC79663); // --warning

  // Composer shell on light surfaces.
  static const lightComposer = Color(0xFFFFFFFF);
  static const lightComposerBorder = Color(0xFFE8E6DC);
  static const lightComposerFocusBorder = Color(0xFFD1CFC5);
  static const lightPlaceholder = Color(0xFF87867F);

  static const lightSendReady = Color(0xFF141413);
  static const lightSendReadyForeground = Color(0xFFFAF9F5);
  static const lightSendDisabled = Color(0xFFE8E6DC);
  static const lightSendDisabledForeground = Color(0xFF87867F);

  static const lightAvatarAssistant = Color(0xFFF0EEE6);
  static const lightAvatarUser = Color(0xFFE8E6DC);
  static const lightAvatarUserText = Color(0xFF3D3D3A);

  static const lightErrorBg = Color(0xFFF7ECEC); // bg-danger
  static const lightErrorBorder = Color(0xFFE8CFCB);

  /// The active theme's palette. Falls back to Claude dark when a test
  /// pumps a bare [ThemeData] with no extension attached.
  static PlumePalette of(BuildContext context) =>
      Theme.of(context).extension<PlumePalette>() ?? PlumePalette.dark;
}

/// Runtime palette attached to [PlumeTheme.light] / [PlumeTheme.dark].
///
/// Widgets read it through `PlumeColors.of(context)` so every surface
/// follows the active theme instead of baking one mode's constants into
/// `const` expressions.
@immutable
class PlumePalette extends ThemeExtension<PlumePalette> {
  const PlumePalette({
    required this.canvas,
    required this.panel,
    required this.elevated,
    required this.cardHover,
    required this.input,
    required this.composer,
    required this.composerBorder,
    required this.composerFocusBorder,
    required this.outline,
    required this.outlineStrong,
    required this.outlineHover,
    required this.text,
    required this.muted,
    required this.subtle,
    required this.accent,
    required this.accentForeground,
    required this.accentHover,
    required this.green,
    required this.danger,
    required this.warning,
    required this.errorBg,
    required this.errorBorder,
    required this.betaBg,
    required this.betaBorder,
    required this.betaText,
    required this.sendReady,
    required this.sendReadyForeground,
    required this.sendDisabled,
    required this.sendDisabledForeground,
    required this.avatarAssistant,
    required this.avatarUser,
    required this.avatarUserText,
    required this.placeholder,
  });

  final Color canvas;
  final Color panel;
  final Color elevated;
  final Color cardHover;
  final Color input;
  final Color composer;
  final Color composerBorder;
  final Color composerFocusBorder;
  final Color outline;
  final Color outlineStrong;
  final Color outlineHover;
  final Color text;
  final Color muted;
  final Color subtle;
  final Color accent;
  final Color accentForeground;
  final Color accentHover;
  final Color green;
  final Color danger;
  final Color warning;
  final Color errorBg;
  final Color errorBorder;
  final Color betaBg;
  final Color betaBorder;
  final Color betaText;
  final Color sendReady;
  final Color sendReadyForeground;
  final Color sendDisabled;
  final Color sendDisabledForeground;
  final Color avatarAssistant;
  final Color avatarUser;
  final Color avatarUserText;
  final Color placeholder;

  /// Claude light — warm ivory surfaces, cream borders, near-black ink.
  static const light = PlumePalette(
    canvas: PlumeColors.lightCanvas,
    panel: PlumeColors.lightPanel,
    elevated: PlumeColors.lightElevated,
    cardHover: PlumeColors.lightCardHover,
    input: PlumeColors.lightInput,
    composer: PlumeColors.lightComposer,
    composerBorder: PlumeColors.lightComposerBorder,
    composerFocusBorder: PlumeColors.lightComposerFocusBorder,
    outline: PlumeColors.lightOutline,
    outlineStrong: PlumeColors.lightOutlineStrong,
    outlineHover: PlumeColors.lightOutlineStrong,
    text: PlumeColors.lightText,
    muted: PlumeColors.lightMuted,
    subtle: PlumeColors.lightSubtle,
    accent: PlumeColors.accent,
    accentForeground: PlumeColors.accentForeground,
    accentHover: PlumeColors.accentHover,
    green: PlumeColors.lightSuccess,
    danger: PlumeColors.lightDanger,
    warning: PlumeColors.lightWarning,
    errorBg: PlumeColors.lightErrorBg,
    errorBorder: PlumeColors.lightErrorBorder,
    betaBg: PlumeColors.betaBg,
    betaBorder: PlumeColors.betaBorder,
    betaText: PlumeColors.betaText,
    sendReady: PlumeColors.lightSendReady,
    sendReadyForeground: PlumeColors.lightSendReadyForeground,
    sendDisabled: PlumeColors.lightSendDisabled,
    sendDisabledForeground: PlumeColors.lightSendDisabledForeground,
    avatarAssistant: PlumeColors.lightAvatarAssistant,
    avatarUser: PlumeColors.lightAvatarUser,
    avatarUserText: PlumeColors.lightAvatarUserText,
    placeholder: PlumeColors.lightPlaceholder,
  );

  /// Claude dark — warm olive-charcoal surfaces, cream ink.
  static const dark = PlumePalette(
    canvas: PlumeColors.canvas,
    panel: PlumeColors.panel,
    elevated: PlumeColors.elevated,
    cardHover: PlumeColors.cardHover,
    input: PlumeColors.input,
    composer: PlumeColors.composer,
    composerBorder: PlumeColors.composerBorder,
    composerFocusBorder: PlumeColors.composerFocusBorder,
    outline: PlumeColors.outline,
    outlineStrong: PlumeColors.outlineStrong,
    outlineHover: PlumeColors.outlineHover,
    text: PlumeColors.text,
    muted: PlumeColors.muted,
    subtle: PlumeColors.subtle,
    accent: PlumeColors.accent,
    accentForeground: PlumeColors.accentForeground,
    accentHover: PlumeColors.accentHover,
    green: PlumeColors.green,
    danger: PlumeColors.danger,
    warning: PlumeColors.warning,
    errorBg: PlumeColors.errorBg,
    errorBorder: PlumeColors.errorBorder,
    betaBg: PlumeColors.betaBg,
    betaBorder: PlumeColors.betaBorder,
    betaText: PlumeColors.betaText,
    sendReady: PlumeColors.sendReady,
    sendReadyForeground: PlumeColors.sendReadyForeground,
    sendDisabled: PlumeColors.sendDisabled,
    sendDisabledForeground: PlumeColors.sendDisabledForeground,
    avatarAssistant: PlumeColors.avatarAssistant,
    avatarUser: PlumeColors.avatarUser,
    avatarUserText: PlumeColors.avatarUserText,
    placeholder: PlumeColors.placeholder,
  );

  // Palette identity only — themes never animate between modes, so a hard
  // switch beats thirty Color.lerp calls per frame.
  @override
  PlumePalette copyWith() => this;

  @override
  PlumePalette lerp(covariant PlumePalette? other, double t) =>
      t < 0.5 ? this : (other ?? this);
}

/// Border radii — `--radius`, `--radius-sm`, `--radius-lg` plus the
/// component-specific radii used across the frontend.
abstract final class PlumeMetrics {
  static const radius = 12.0; // --radius
  static const radiusSm = 8.0; // --radius-sm
  static const radiusLg = 16.0; // --radius-lg
  static const radiusInput = 7.0; // .input-wrap
  static const radiusSidebarItem = 7.0; // .sb-item
  static const radiusAvatar = 5.0; // .msg-avatar
  static const radiusSend = 4.0; // .send
  static const radiusPill = 999.0; // .home-chip
  static const shadowSm = [
    BoxShadow(color: Color(0x4D000000), blurRadius: 2, offset: Offset(0, 1)),
  ];
  static const shadow = [
    BoxShadow(color: Color(0x59000000), blurRadius: 16, offset: Offset(0, 4)),
  ];
  static const shadowLg = [
    BoxShadow(color: Color(0x80000000), blurRadius: 48, offset: Offset(0, 16)),
  ];
}

abstract final class PlumeTheme {
  static const _fontFamily = 'Inter';
  static const _fontFallback = ['Segoe UI', 'Roboto', 'Helvetica', 'Arial'];

  /// Frontend tracks text at `--tracking: -0.01em`.
  static TextStyle _uiText(
    double size, {
    FontWeight weight = FontWeight.w400,
    double? letterSpacing,
    double height = 1.55,
    Color? color,
  }) {
    return TextStyle(
      fontFamily: _fontFamily,
      fontFamilyFallback: _fontFallback,
      fontSize: size,
      fontWeight: weight,
      height: height,
      letterSpacing: letterSpacing ?? size * -0.01,
      color: color,
    );
  }

  /// `--accent-foreground`: dark text sits on light accents and vice versa.
  static Color accentForeground(Color accent) {
    double channel(double value) {
      return value <= 0.04045
          ? value / 12.92
          : math.pow((value + 0.055) / 1.055, 2.4).toDouble();
    }

    final luminance =
        0.2126 * channel(accent.r) +
        0.7152 * channel(accent.g) +
        0.0722 * channel(accent.b);
    return luminance > 0.179 ? PlumeColors.accentForeground : Colors.white;
  }

  static TextTheme _darkTextTheme() {
    return TextTheme(
      displayLarge: _uiText(28, weight: FontWeight.w500, letterSpacing: -0.42),
      displayMedium: _uiText(24, weight: FontWeight.w500, letterSpacing: -0.36),
      displaySmall: _uiText(20, weight: FontWeight.w500, letterSpacing: -0.4),
      headlineLarge: _uiText(20, weight: FontWeight.w500, letterSpacing: -0.4),
      headlineMedium: _uiText(
        18,
        weight: FontWeight.w500,
        letterSpacing: -0.28,
      ),
      headlineSmall: _uiText(16, weight: FontWeight.w500, letterSpacing: -0.24),
      titleLarge: _uiText(20, weight: FontWeight.w500, letterSpacing: -0.4),
      titleMedium: _uiText(13.5, weight: FontWeight.w500),
      titleSmall: _uiText(12.5, weight: FontWeight.w500),
      bodyLarge: _uiText(13.5, height: 1.6),
      bodyMedium: _uiText(12.5, height: 1.55),
      bodySmall: _uiText(11.5, height: 1.55),
      labelLarge: _uiText(12.5, weight: FontWeight.w500),
      labelMedium: _uiText(11.5),
      labelSmall: _uiText(10.5),
    );
  }

  static ThemeData dark(Color accent) {
    final scheme =
        ColorScheme.fromSeed(
          seedColor: accent,
          brightness: Brightness.dark,
          surface: PlumeColors.panel,
        ).copyWith(
          primary: accent,
          onPrimary: accentForeground(accent),
          primaryContainer: accent.withValues(alpha: 0.12),
          onPrimaryContainer: accent,
          secondary: accent,
          onSecondary: accentForeground(accent),
          secondaryContainer: PlumeColors.elevated,
          onSecondaryContainer: PlumeColors.text,
          tertiary: PlumeColors.green,
          onTertiary: PlumeColors.accentForeground,
          surface: PlumeColors.panel,
          onSurface: PlumeColors.text,
          onSurfaceVariant: PlumeColors.muted,
          surfaceContainerLowest: PlumeColors.canvas,
          surfaceContainerLow: PlumeColors.canvas,
          surfaceContainer: PlumeColors.panel,
          surfaceContainerHigh: PlumeColors.elevated,
          surfaceContainerHighest: PlumeColors.cardHover,
          outline: PlumeColors.outline,
          outlineVariant: PlumeColors.outlineStrong,
          error: PlumeColors.danger,
          onError: PlumeColors.accentForeground,
          onErrorContainer: PlumeColors.danger,
          shadow: Colors.black,
          scrim: Colors.black54,
        );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      extensions: const [PlumePalette.dark],
      scaffoldBackgroundColor: PlumeColors.canvas,
      dividerColor: PlumeColors.outline,
      fontFamily: _fontFamily,
      fontFamilyFallback: _fontFallback,
      hoverColor: PlumeColors.elevated,
      focusColor: accent.withValues(alpha: 0.12),
      splashColor: PlumeColors.elevated,
      iconTheme: const IconThemeData(color: PlumeColors.muted, size: 20),
      textTheme: _darkTextTheme(),
      appBarTheme: AppBarTheme(
        backgroundColor: PlumeColors.panel,
        foregroundColor: PlumeColors.text,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        toolbarHeight: 46,
        titleTextStyle: _uiText(
          13.5,
          weight: FontWeight.w500,
          color: PlumeColors.text,
        ),
        shape: const Border(bottom: BorderSide(color: PlumeColors.outline)),
        iconTheme: const IconThemeData(color: PlumeColors.muted, size: 20),
      ),
      drawerTheme: const DrawerThemeData(
        backgroundColor: PlumeColors.panel,
        surfaceTintColor: Colors.transparent,
        width: 300,
      ),
      cardTheme: CardThemeData(
        color: PlumeColors.panel,
        elevation: 0,
        margin: EdgeInsets.zero,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.outline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: PlumeColors.canvas,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 12,
        ),
        hintStyle: _uiText(12.5, color: PlumeColors.subtle),
        labelStyle: _uiText(12.5, color: PlumeColors.subtle),
        prefixIconColor: PlumeColors.subtle,
        suffixIconColor: PlumeColors.subtle,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: const BorderSide(color: PlumeColors.outline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: const BorderSide(color: PlumeColors.outline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: BorderSide(color: accent, width: 1.2),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: const BorderSide(color: PlumeColors.danger),
        ),
      ),
      listTileTheme: ListTileThemeData(
        iconColor: PlumeColors.subtle,
        selectedColor: PlumeColors.text,
        selectedTileColor: PlumeColors.elevated,
        tileColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSidebarItem),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12),
        titleTextStyle: _uiText(12.5, color: PlumeColors.muted),
        subtitleTextStyle: _uiText(11.5, color: PlumeColors.subtle),
        leadingAndTrailingTextStyle: _uiText(11.5, color: PlumeColors.subtle),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: PlumeColors.panel,
        surfaceTintColor: Colors.transparent,
        indicatorColor: PlumeColors.elevated,
        height: 64,
        elevation: 0,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          return IconThemeData(
            color: states.contains(WidgetState.selected)
                ? PlumeColors.text
                : PlumeColors.subtle,
            size: 21,
          );
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontFamily: _fontFamily,
            fontSize: 10.5,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
            letterSpacing: -0.1,
            color: selected ? PlumeColors.text : PlumeColors.subtle,
          );
        }),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: accentForeground(accent),
          disabledBackgroundColor: PlumeColors.elevated,
          disabledForegroundColor: PlumeColors.subtle,
          textStyle: _uiText(12.5, weight: FontWeight.w500),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: PlumeColors.text,
          side: const BorderSide(color: PlumeColors.outline),
          textStyle: _uiText(11.5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: PlumeColors.muted,
          textStyle: _uiText(11.5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: PlumeColors.elevated,
        contentTextStyle: _uiText(12.5, color: PlumeColors.text),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: PlumeColors.panel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.outline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
        titleTextStyle: _uiText(
          16,
          weight: FontWeight.w500,
          color: PlumeColors.text,
        ),
        contentTextStyle: _uiText(12.5, color: PlumeColors.muted),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: PlumeColors.panel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: PlumeColors.outline,
        thickness: 1,
        space: 1,
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: PlumeColors.accent,
        linearTrackColor: PlumeColors.elevated,
        circularTrackColor: PlumeColors.elevated,
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: accent,
        thumbColor: accent,
        inactiveTrackColor: PlumeColors.outlineStrong,
        overlayColor: accent.withValues(alpha: 0.12),
        trackHeight: 3,
        thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6),
      ),
      switchTheme: SwitchThemeData(
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return PlumeColors.outlineStrong;
        }),
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return accentForeground(accent);
          }
          return PlumeColors.muted;
        }),
        trackOutlineColor: const WidgetStatePropertyAll(PlumeColors.outline),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return Colors.transparent;
        }),
        checkColor: WidgetStatePropertyAll(accentForeground(accent)),
        side: const BorderSide(color: PlumeColors.outlineStrong),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      ),
      radioTheme: RadioThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return PlumeColors.subtle;
        }),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: PlumeColors.text,
        unselectedLabelColor: PlumeColors.subtle,
        indicatorColor: accent,
        labelStyle: _uiText(12.5, weight: FontWeight.w500),
        unselectedLabelStyle: _uiText(12.5),
      ),
      scrollbarTheme: ScrollbarThemeData(
        thumbColor: const WidgetStatePropertyAll(PlumeColors.outlineStrong),
        radius: const Radius.circular(4),
        thickness: const WidgetStatePropertyAll(4),
        interactive: true,
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: PlumeColors.panel,
        surfaceTintColor: Colors.transparent,
        elevation: 8,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.outline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
        ),
        textStyle: _uiText(12.5, color: PlumeColors.text),
      ),
      menuTheme: MenuThemeData(
        style: MenuStyle(
          backgroundColor: const WidgetStatePropertyAll(PlumeColors.panel),
          surfaceTintColor: const WidgetStatePropertyAll(Colors.transparent),
          side: const WidgetStatePropertyAll(
            BorderSide(color: PlumeColors.outline),
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
            ),
          ),
        ),
      ),
      expansionTileTheme: const ExpansionTileThemeData(
        backgroundColor: Colors.transparent,
        collapsedBackgroundColor: Colors.transparent,
        iconColor: PlumeColors.muted,
        collapsedIconColor: PlumeColors.subtle,
        textColor: PlumeColors.text,
        collapsedTextColor: PlumeColors.text,
        shape: Border(),
        collapsedShape: Border(),
      ),
    );
  }

  static ThemeData light(Color accent) {
    final scheme =
        ColorScheme.fromSeed(
          seedColor: accent,
          brightness: Brightness.light,
          surface: PlumeColors.lightPanel,
        ).copyWith(
          primary: accent,
          onPrimary: accentForeground(accent),
          secondary: accent,
          onSecondary: accentForeground(accent),
          surface: PlumeColors.lightPanel,
          onSurface: PlumeColors.lightText,
          onSurfaceVariant: PlumeColors.lightMuted,
          surfaceContainerLowest: PlumeColors.lightCanvas,
          surfaceContainerLow: PlumeColors.lightCanvas,
          surfaceContainer: PlumeColors.lightPanel,
          surfaceContainerHigh: PlumeColors.lightElevated,
          surfaceContainerHighest: PlumeColors.lightCardHover,
          outline: PlumeColors.lightOutline,
          outlineVariant: PlumeColors.lightOutlineStrong,
          error: PlumeColors.lightDanger,
          onError: Colors.white,
        );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      extensions: const [PlumePalette.light],
      scaffoldBackgroundColor: PlumeColors.lightCanvas,
      dividerColor: PlumeColors.lightOutline,
      fontFamily: _fontFamily,
      fontFamilyFallback: _fontFallback,
      hoverColor: PlumeColors.lightElevated,
      focusColor: accent.withValues(alpha: 0.12),
      splashColor: PlumeColors.lightElevated,
      iconTheme: const IconThemeData(color: PlumeColors.lightMuted, size: 20),
      textTheme: _darkTextTheme().copyWith(
        bodyLarge: _uiText(13.5, height: 1.6, color: PlumeColors.lightText),
        bodyMedium: _uiText(12.5, height: 1.55, color: PlumeColors.lightText),
        bodySmall: _uiText(11.5, color: PlumeColors.lightMuted),
        titleMedium: _uiText(
          13.5,
          weight: FontWeight.w500,
          color: PlumeColors.lightText,
        ),
        titleSmall: _uiText(
          12.5,
          weight: FontWeight.w500,
          color: PlumeColors.lightText,
        ),
        labelLarge: _uiText(
          12.5,
          weight: FontWeight.w500,
          color: PlumeColors.lightText,
        ),
        labelMedium: _uiText(11.5, color: PlumeColors.lightMuted),
        labelSmall: _uiText(10.5, color: PlumeColors.lightSubtle),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: PlumeColors.lightPanel,
        foregroundColor: PlumeColors.lightText,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        toolbarHeight: 46,
        titleTextStyle: _uiText(
          13.5,
          weight: FontWeight.w500,
          color: PlumeColors.lightText,
        ),
        shape: const Border(
          bottom: BorderSide(color: PlumeColors.lightOutline),
        ),
        iconTheme: const IconThemeData(color: PlumeColors.lightMuted, size: 20),
      ),
      drawerTheme: const DrawerThemeData(
        backgroundColor: PlumeColors.lightPanel,
        surfaceTintColor: Colors.transparent,
        width: 300,
      ),
      cardTheme: CardThemeData(
        color: PlumeColors.lightPanel,
        elevation: 0,
        margin: EdgeInsets.zero,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.lightOutline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: PlumeColors.lightCanvas,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 12,
        ),
        hintStyle: _uiText(12.5, color: PlumeColors.lightSubtle),
        prefixIconColor: PlumeColors.lightSubtle,
        suffixIconColor: PlumeColors.lightSubtle,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: const BorderSide(color: PlumeColors.lightOutline),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: const BorderSide(color: PlumeColors.lightOutline),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          borderSide: BorderSide(color: accent, width: 1.2),
        ),
      ),
      listTileTheme: ListTileThemeData(
        iconColor: PlumeColors.lightSubtle,
        selectedColor: PlumeColors.lightText,
        selectedTileColor: PlumeColors.lightElevated,
        tileColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSidebarItem),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 12),
        titleTextStyle: _uiText(12.5, color: PlumeColors.lightMuted),
        subtitleTextStyle: _uiText(11.5, color: PlumeColors.lightSubtle),
        leadingAndTrailingTextStyle: _uiText(
          11.5,
          color: PlumeColors.lightSubtle,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: PlumeColors.lightPanel,
        surfaceTintColor: Colors.transparent,
        indicatorColor: PlumeColors.lightElevated,
        height: 64,
        elevation: 0,
        iconTheme: WidgetStateProperty.resolveWith((states) {
          return IconThemeData(
            color: states.contains(WidgetState.selected)
                ? PlumeColors.lightText
                : PlumeColors.lightSubtle,
            size: 21,
          );
        }),
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontFamily: _fontFamily,
            fontSize: 10.5,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w400,
            color: selected ? PlumeColors.lightText : PlumeColors.lightSubtle,
          );
        }),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: accent,
          foregroundColor: accentForeground(accent),
          textStyle: _uiText(12.5, weight: FontWeight.w500),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: PlumeColors.lightText,
          side: const BorderSide(color: PlumeColors.lightOutline),
          textStyle: _uiText(11.5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: PlumeColors.lightMuted,
          textStyle: _uiText(11.5),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
          ),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: PlumeColors.lightElevated,
        contentTextStyle: _uiText(12.5, color: PlumeColors.lightText),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: PlumeColors.lightPanel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.lightOutline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radius),
        ),
        titleTextStyle: _uiText(
          16,
          weight: FontWeight.w500,
          color: PlumeColors.lightText,
        ),
        contentTextStyle: _uiText(12.5, color: PlumeColors.lightMuted),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: PlumeColors.lightPanel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: PlumeColors.lightOutline,
        thickness: 1,
        space: 1,
      ),
      progressIndicatorTheme: const ProgressIndicatorThemeData(
        color: PlumeColors.accent,
        linearTrackColor: PlumeColors.lightElevated,
        circularTrackColor: PlumeColors.lightElevated,
      ),
      sliderTheme: SliderThemeData(
        activeTrackColor: accent,
        thumbColor: accent,
        inactiveTrackColor: PlumeColors.lightOutlineStrong,
        overlayColor: accent.withValues(alpha: 0.12),
        trackHeight: 3,
        thumbShape: const RoundSliderThumbShape(enabledThumbRadius: 6),
      ),
      switchTheme: SwitchThemeData(
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return PlumeColors.lightOutlineStrong;
        }),
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) {
            return accentForeground(accent);
          }
          return PlumeColors.lightMuted;
        }),
        trackOutlineColor: const WidgetStatePropertyAll(
          PlumeColors.lightOutline,
        ),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return Colors.transparent;
        }),
        checkColor: WidgetStatePropertyAll(accentForeground(accent)),
        side: const BorderSide(color: PlumeColors.lightOutlineStrong),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      ),
      radioTheme: RadioThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return accent;
          return PlumeColors.lightSubtle;
        }),
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: PlumeColors.lightText,
        unselectedLabelColor: PlumeColors.lightSubtle,
        indicatorColor: accent,
        labelStyle: _uiText(12.5, weight: FontWeight.w500),
        unselectedLabelStyle: _uiText(12.5),
      ),
      scrollbarTheme: ScrollbarThemeData(
        thumbColor: const WidgetStatePropertyAll(
          PlumeColors.lightOutlineStrong,
        ),
        radius: const Radius.circular(4),
        thickness: const WidgetStatePropertyAll(4),
        interactive: true,
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: PlumeColors.lightPanel,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          side: const BorderSide(color: PlumeColors.lightOutline),
          borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
        ),
        textStyle: _uiText(12.5, color: PlumeColors.lightText),
      ),
      menuTheme: MenuThemeData(
        style: MenuStyle(
          backgroundColor: const WidgetStatePropertyAll(PlumeColors.lightPanel),
          surfaceTintColor: const WidgetStatePropertyAll(Colors.transparent),
          side: const WidgetStatePropertyAll(
            BorderSide(color: PlumeColors.lightOutline),
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(PlumeMetrics.radiusSm),
            ),
          ),
        ),
      ),
      expansionTileTheme: const ExpansionTileThemeData(
        backgroundColor: Colors.transparent,
        collapsedBackgroundColor: Colors.transparent,
        iconColor: PlumeColors.lightMuted,
        collapsedIconColor: PlumeColors.lightSubtle,
        textColor: PlumeColors.lightText,
        collapsedTextColor: PlumeColors.lightText,
        shape: Border(),
        collapsedShape: Border(),
      ),
    );
  }
}
