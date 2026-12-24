import 'package:flutter/material.dart';

/// Shared motion durations & curves aligned with references/design-craft.md.
abstract final class AppMotion {
  static const Duration micro = Duration(milliseconds: 150);
  static const Duration overlay = Duration(milliseconds: 260);
  static const Duration page = Duration(milliseconds: 320);
  static const Curve easeOut = Curves.easeOutCubic;
}

/// Token-anchored gradients with flat fallback support.
abstract final class AppGradients {
  static LinearGradient surfaceAccent(Color primary, Color surface) => LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [primary, Color.lerp(primary, surface, 0.25) ?? primary],
      );
}

/// Layout-matched shimmer placeholder box that respects MediaQuery.disableAnimations
/// and always disposes its AnimationController.
/// Note: in flutter test, use tester.pump(Duration(...)) instead of pumpAndSettle().
class AppSkeletonBox extends StatefulWidget {
  const AppSkeletonBox({
    super.key,
    required this.width,
    required this.height,
    this.borderRadius = const BorderRadius.all(Radius.circular(12)),
  });

  final double width;
  final double height;
  final BorderRadius borderRadius;

  @override
  State<AppSkeletonBox> createState() => _AppSkeletonBoxState();
}

class _AppSkeletonBoxState extends State<AppSkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final disableMotion = MediaQuery.maybeOf(context)?.disableAnimations ?? false;
    if (disableMotion) {
      _controller.stop();
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final base = isDark ? const Color(0xFF23272F) : const Color(0xFFE6E8EC);
    final highlight = isDark ? const Color(0xFF2F3540) : const Color(0xFFF3F4F6);

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final stop = _controller.value;
        return Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            borderRadius: widget.borderRadius,
            gradient: LinearGradient(
              begin: Alignment(-1.0 + stop * 2.0, 0),
              end: Alignment(0.5 + stop * 2.0, 0),
              colors: [base, highlight, base],
            ),
          ),
        );
      },
    );
  }
}
