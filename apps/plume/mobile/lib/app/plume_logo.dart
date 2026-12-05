import 'package:flutter/material.dart';

/// The Plume feather mark — exact port of `frontend/src/PlumeLogo.tsx`
/// (24×24 viewBox, `stroke-width` 1.75, round caps and joins).
class PlumeFeatherLogo extends StatelessWidget {
  const PlumeFeatherLogo({this.size = 16, this.color, super.key});

  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return CustomPaint(
      size: Size.square(size),
      painter: _FeatherPainter(color ?? Theme.of(context).colorScheme.primary),
    );
  }
}

class _FeatherPainter extends CustomPainter {
  const _FeatherPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / 24;
    canvas.scale(scale);

    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.75
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    // Body: M12.67 19 a2 2 0 0 0 1.416-.588 l6.154-6.172
    //       a6 6 0 0 0-8.49-8.49 L5.586 9.914 A2 2 0 0 0 5 11.328
    //       V18 a1 1 0 0 0 1 1 z
    final body = Path()
      ..moveTo(12.67, 19)
      ..relativeArcToPoint(
        const Offset(1.416, -0.588),
        radius: const Radius.circular(2),
        rotation: 0,
        largeArc: false,
        clockwise: false,
      )
      ..relativeLineTo(6.154, -6.172)
      ..relativeArcToPoint(
        const Offset(-8.49, -8.49),
        radius: const Radius.circular(6),
        rotation: 0,
        largeArc: false,
        clockwise: false,
      )
      ..lineTo(5.586, 9.914)
      ..arcToPoint(
        const Offset(5, 11.328),
        radius: const Radius.circular(2),
        rotation: 0,
        largeArc: false,
        clockwise: false,
      )
      ..lineTo(5, 18)
      ..relativeArcToPoint(
        const Offset(1, 1),
        radius: const Radius.circular(1),
        rotation: 0,
        largeArc: false,
        clockwise: false,
      )
      ..close();

    canvas.drawPath(body, paint);

    // Shaft: M16 8 L2 22
    canvas.drawPath(
      Path()
        ..moveTo(16, 8)
        ..lineTo(2, 22),
      paint,
    );

    // Ribs: M17.5 15 H9
    canvas.drawPath(
      Path()
        ..moveTo(17.5, 15)
        ..lineTo(9, 15),
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant _FeatherPainter oldDelegate) =>
      oldDelegate.color != color;
}

/// The three-bar brand mark used in the frontend titlebar
/// (`.brand-mark`: 4px bars, 2px gaps, 180° rotated gradient).
class PlumeBrandMark extends StatelessWidget {
  const PlumeBrandMark({this.size = 16, this.color, super.key});

  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final markColor = color ?? Theme.of(context).colorScheme.primary;
    return CustomPaint(
      size: Size.square(size),
      painter: _BrandMarkPainter(markColor),
    );
  }
}

class _BrandMarkPainter extends CustomPainter {
  const _BrandMarkPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    // Post-rotation layout: top-aligned bars of 7 / 13 / 9 (of a 16px box).
    const heights = [7.0, 13.0, 9.0];
    const unit = 16.0;
    final scale = size.width / unit;
    final barWidth = 4 * scale;
    final gap = 2 * scale;
    final radius = Radius.circular(2 * scale);

    final paint = Paint();
    for (var i = 0; i < heights.length; i++) {
      final top = Rect.fromLTWH(
        i * (barWidth + gap),
        0,
        barWidth,
        heights[i] * scale,
      );
      paint.shader = LinearGradient(
        begin: Alignment.topCenter,
        end: Alignment.bottomCenter,
        colors: [color.withValues(alpha: 0.62), color],
      ).createShader(top);
      canvas.drawRRect(RRect.fromRectAndRadius(top, radius), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _BrandMarkPainter oldDelegate) =>
      oldDelegate.color != color;
}

/// Glow shadow behind the titlebar logo
/// (`filter: drop-shadow(0 0 8px var(--accent-shadow))`).
List<BoxShadow> accentGlow(Color accent, {double radius = 8}) => [
  BoxShadow(
    color: accent.withValues(alpha: 0.3),
    blurRadius: radius,
    spreadRadius: 0,
  ),
];
