import React, { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, StyleSheet, ViewStyle } from "react-native";

export interface SkeletonProps {
  width: number | `${number}%`;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

/**
 * Layout-matched loading placeholder for React Native.
 * Mirrors the exact dimensions & borderRadius of the designed element,
 * respects AccessibilityInfo.isReduceMotionEnabled, and stops cleanly on unmount.
 */
export function Skeleton({ width, height, borderRadius = 12, style }: SkeletonProps) {
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let mounted = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduceMotion) => {
        if (!mounted || reduceMotion) return;
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(opacity, { toValue: 0.9, duration: 600, useNativeDriver: true }),
            Animated.timing(opacity, { toValue: 0.45, duration: 600, useNativeDriver: true }),
          ]),
        );
        loop.start();
      })
      .catch(() => {});

    return () => {
      mounted = false;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.base, { width, height, borderRadius, opacity }, style]}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: "#E6E8EC",
  },
});
