/** Live Skia preview. PNGs are rendered separately from immutable recorder snapshots. */
import React, { useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import {
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import {
  Canvas,
  Path,
  Fill,
  Skia,
  useImage,
  Image,
} from '@shopify/react-native-skia';
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
  type GestureStateChangeEvent,
  type GestureUpdateEvent,
  type PanGestureHandlerEventPayload,
} from 'react-native-gesture-handler';
import { useSharedValue, useDerivedValue } from 'react-native-reanimated';
import type { StrokePoint, BaybayinClass, RecordedStroke } from '@baya/shared-types';
import { penWidth } from '../src/services/geometry';
import { inkPng } from '../src/services/inkPng';
import { BAYBAYIN_REFERENCE_IMAGES } from '../src/data/baybayinReferenceImages';

// ---------------------------------------------------------------------------
// Public handle (Slice 2)
// ---------------------------------------------------------------------------

/**
 * Imperative handle exposed via forwardRef.
 * Skia internals are NOT leaked — only plain JS types are returned.
 */
export interface DrawingCanvasHandle {
  captureImage: (strokes: RecordedStroke[]) => Promise<Uint8Array>;
  /** Clears the canvas ink visually. */
  clear: () => void;
  /** Redraws the canvas from a given set of strokes (used for undo). */
  redraw: (strokes: RecordedStroke[]) => void;
  /** Checks if the canvas has any ink */
  hasInk: () => boolean;
  /** Returns the logical-pixel dimensions used by touch input and capture. */
  getDimensions: () => CanvasDimensions;
}

export interface CanvasDimensions {
  width: number;
  height: number;
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface DrawingCanvasProps {
  /** Called when the user lifts their finger at the end of a stroke. */
  onStrokeEnd?: (telemetry: StrokePoint[]) => void;
  /** Called when the internal clear button is tapped. */
  onClear?: () => void;
  /** Real rendered canvas width in logical pixels. */
  width: number;
  /** Real rendered canvas height in logical pixels. */
  height: number;
  /** Optional override style for the outer container. */
  containerStyle?: ViewStyle;

  /** Should the target guide be displayed? */
  showGuide?: boolean;
  /** The class string to find the guide for (e.g. 'ba') */
  targetClass?: string;

  // ── Slice 2 — attempt-level gesture callbacks (all optional) ──────────────

  /**
   * Called on touch-down (pan gesture begin) with the initial canvas coordinates.
   * Use this to signal the start of a new stroke to the parent's recorder.
   */
  onGestureBegin?: (x: number, y: number, width: number, height: number) => void;

  /**
   * Called on touch-move (pan gesture change) with updated canvas coordinates.
   * Use this to append points to the parent's recorder.
   */
  onGestureMove?: (x: number, y: number, width: number, height: number) => void;

  /**
   * Called on touch-up (pan gesture end).
   * Use this to finalize the current stroke in the parent's recorder.
   */
  onGestureEnd?: () => void;

  /**
   * Called when the gesture is interrupted or cancelled by the system.
   * Use this to mark the current attempt as invalid.
   */
  onGestureCancel?: () => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

const DrawingCanvas = forwardRef<DrawingCanvasHandle, DrawingCanvasProps>(
  function DrawingCanvas(
    {
      onStrokeEnd,
      width,
      height,
      containerStyle,
      showGuide = true,
      targetClass = '',
      onGestureBegin,
      onGestureMove,
      onGestureEnd,
      onGestureCancel,
      onClear,
    },
    ref,
  ) {
    // Determine the correct reference image asset using the statically mapped registry
    const validClass = targetClass.toLowerCase() as BaybayinClass;
    const guideAssetId = BAYBAYIN_REFERENCE_IMAGES[validClass] ?? null;
    
    // useImage handles loading the static require() asset into a Skia Image.
    // It returns null while loading, which safely hides the guide until ready.
    const guideImage = useImage(guideAssetId);
    // ── Visual state (drives Skia GPU render) ──────────────────────────────
    // A single accumulated SkPath that grows as the user draws.
    // We mark it volatile so Skia skips the immutable-path cache.
    const skiaPath = useSharedValue(
      Skia.Path.Make().setIsVolatile(true)
    );

    // Pipe the shared value into a derived value that Skia's <Path> can consume.
    // useDerivedValue re-evaluates on the UI thread whenever skiaPath.value changes.
    const animatedPath = useDerivedValue(() => skiaPath.value);

    // ── Telemetry state (drives ML inference) ─────────────────────────────
    // Plain ref — no re-renders needed, no Reanimated overhead.
    // Stores the points of the *current stroke* only.
    // Reset on each onBegin so that onStrokeEnd receives a clean single-stroke array.
    const telemetryRef = useRef<StrokePoint[]>([]);

    // ── Pan gesture ───────────────────────────────────────────────────────
      
    const panGesture = Gesture.Pan()
      .runOnJS(true)                   // explicit JS-thread execution (RNGH 3.x method)
      .minDistance(0)                  // activate immediately on touch-down
      .onBegin((e: GestureStateChangeEvent<PanGestureHandlerEventPayload>) => {
        // Start of a new stroke — reset the telemetry buffer.
        telemetryRef.current = [];

        // Copy the existing path so Reanimated detects a value change,
        // then add the opening moveTo for this stroke.
        const next = skiaPath.value.copy();
        next.moveTo(e.x, e.y);
        // A round, zero-length segment displays a stationary kudlit without inventing a point.
        next.lineTo(e.x, e.y);
        skiaPath.value = next;

        telemetryRef.current.push({ x: e.x, y: e.y, t: Date.now() });

        // Slice 2 — notify parent recorder of gesture begin.
        onGestureBegin?.(e.x, e.y, width, height);
      })
      .onChange((e: GestureUpdateEvent<PanGestureHandlerEventPayload>) => {
        // Extend the path with a line segment to the latest pointer position.
        const next = skiaPath.value.copy();
        next.lineTo(e.x, e.y);
        skiaPath.value = next;

        telemetryRef.current.push({ x: e.x, y: e.y, t: Date.now() });

        // Slice 2 — notify parent recorder of gesture move.
        onGestureMove?.(e.x, e.y, width, height);
      })
      .onFinalize((e, success) => {
        if (!success) {
          onGestureCancel?.();
          return;
        }
        const last = telemetryRef.current[telemetryRef.current.length - 1];
        if (last && (e.x !== last.x || e.y !== last.y)) {
          const next = skiaPath.value.copy();
          next.lineTo(e.x, e.y);
          skiaPath.value = next;
          telemetryRef.current.push({ x: e.x, y: e.y, t: Date.now() });
          onGestureMove?.(e.x, e.y, width, height);
        }
        onStrokeEnd?.(telemetryRef.current);
        onGestureEnd?.();
      });

    // ── Clear ─────────────────────────────────────────────────────────────
    const handleClear = useCallback(() => {
      // Replace with a fresh volatile path — both ink and telemetry reset.
      skiaPath.value = Skia.Path.Make().setIsVolatile(true);
      telemetryRef.current = [];
      onClear?.();
    }, [skiaPath, onClear]);

    const handleRedraw = useCallback((strokes: RecordedStroke[]) => {
      const nextPath = Skia.Path.Make().setIsVolatile(true);
      for (const stroke of strokes) {
        if (stroke.points.length > 0) {
          nextPath.moveTo(stroke.points[0].x, stroke.points[0].y);
          nextPath.lineTo(stroke.points[0].x, stroke.points[0].y);
          for (let i = 1; i < stroke.points.length; i++) {
            nextPath.lineTo(stroke.points[i].x, stroke.points[i].y);
          }
        }
      }
      skiaPath.value = nextPath;
      telemetryRef.current = []; // current stroke being drawn is reset
    }, [skiaPath]);

    useImperativeHandle(ref, () => ({
      captureImage: async strokes => inkPng({
        strokes, width, height, strokeWidth: penWidth(width, height),
      }),
      clear: handleClear,
      redraw: handleRedraw,
      hasInk: () => !skiaPath.value.isEmpty(),
      getDimensions: () => ({ width, height }),
    }), [handleClear, handleRedraw, skiaPath, width, height]);

    // ── Render ────────────────────────────────────────────────────────────
    return (
      <GestureHandlerRootView style={styles.root}>
        {/* Writing pad */}
        <View style={[styles.canvasContainer, { width, height }, containerStyle]}>
          <GestureDetector gesture={panGesture}>
            {/*
             * The Canvas must be the *direct* child of GestureDetector
             * so that RNGH can attach its touch responder to the same
             * native view that Skia renders into.
             */}
            <Canvas style={{ width, height }}>
              {/*
               * White background fill — MUST be the first child so it renders
               * beneath all ink paths.
               */}
              <Fill color="white" />

              {/* 
               * Trace Guide Layer
               * Rendered beneath user strokes. Only drawn on screen, 
               * ignored by off-screen captureImage.
               * opacity is 0.25 so it's a faint ghost reference.
               */}
              {showGuide && guideImage && (
                <Image
                  image={guideImage}
                  x={width * (40 / 350)}
                  y={height * (40 / 350)}
                  width={width * (270 / 350)}
                  height={height * (270 / 350)}
                  opacity={0.25}
                  fit="contain"
                />
              )}

              {/* User Ink Layer */}
              <Path
                path={animatedPath}
                color="black"
                style="stroke"
                strokeWidth={penWidth(width, height)}
                strokeCap="round"
                strokeJoin="round"
              />
            </Canvas>
          </GestureDetector>

          <View pointerEvents="none" style={styles.outline} />
          {/* Grid overlay hint — decorative, helps users centre their strokes */}
          <View style={styles.crosshairH} pointerEvents="none" />
          
          <View style={styles.crosshairV} pointerEvents="none" />
        </View>

        
      </GestureHandlerRootView>


    );
  }
);

export default DrawingCanvas;

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const CANVAS_BG   = '#1C1630';   // deep indigo — writing pad background
const BORDER_CLR  = '#4A3F7A';   // muted violet border
const GRID_CLR    = '#2A2245';   // subtle grid lines
const BTN_BG      = '#3D3560';
const BTN_TEXT    = '#E8E0FF';
const styles = StyleSheet.create({
  root: {
    alignItems: 'center',
    gap: 16,
  },

  // ── Writing pad ──────────────────────────────────────────────────────
  canvasContainer: {
    backgroundColor: CANVAS_BG,
    borderRadius: 20,

    overflow: 'hidden',
    // Subtle inner shadow simulation via elevation (Android) / shadow (iOS)
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },

  // ── Decorative centre-line guides ─────────────────────────────────────
  outline: { ...StyleSheet.absoluteFill, borderWidth: 2, borderRadius: 20, borderColor: BORDER_CLR },
  crosshairH: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: GRID_CLR,
  },
  crosshairV: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: GRID_CLR,
  },

  // ── Clear button ─────────────────────────────────────────────────────
  clearButton: {
    backgroundColor: BTN_BG,
    paddingVertical: 10,
    paddingHorizontal: 28,
    borderRadius: 10,
  },
  clearButtonText: {
    color: BTN_TEXT,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
