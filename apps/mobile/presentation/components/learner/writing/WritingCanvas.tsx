import { GavinoGlyph } from '../../ui/GavinoGlyph';
import { AccessibilityView } from '../../../localization/components';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { WRITING_INPUT_LIMITS } from '../../../../content/writingCanvasValidation';
import { PracticeCues } from './PracticeCues';
import Svg, { Path } from 'react-native-svg';
import { Colors, Radius } from '../../../../constants/theme';
import { appendTouchPoint, strokePath, type StrokeData } from '../../../../content/writingEngine';

const inside = (point: { x: number; y: number }) => Number.isFinite(point.x) && Number.isFinite(point.y) && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;

export type WritingCanvasSize = { width: number; height: number };

const InkPath = React.memo(function InkPath({ stroke, weight, uniform }: {
  stroke: StrokeData[number]; weight: number; uniform?: boolean;
}) {
  return <Path d={strokePath(stroke) + (stroke.length===1?' l0.01,0':'')} fill="none"
    stroke={Colors.textPrimary} strokeLinecap="round" strokeLinejoin="round"
    vectorEffect={uniform ? 'non-scaling-stroke' : undefined} strokeWidth={weight}/>;
});

export function WritingCanvas({ practice, children, label, strokes, onChange, onInputFault, onStrokeActive, onStrokeEnd, onSizeChange, hintImage, compact, dense = false, fillHeight = false, uniformInk = false, aspectAwareInput = false, disabled = false, targetRef }: { practice?: React.ComponentProps<typeof PracticeCues>['hints']; children?:React.ReactNode; label?:string; strokes: StrokeData; onChange: (strokes: StrokeData) => void; onInputFault?: (fault: 'overflow'|'interrupted') => void; onStrokeActive?: (active:boolean) => void; onStrokeEnd?: (strokes: StrokeData) => void; onSizeChange?: (size: WritingCanvasSize) => void; hintImage?: number; compact: boolean; dense?: boolean; fillHeight?: boolean; uniformInk?: boolean; aspectAwareInput?: boolean; disabled?: boolean; targetRef?: React.RefObject<View | null> }) {
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [drawing, setDrawing] = useState(false);
  const working = useRef<StrokeData>(strokes);
  const activeStroke = useRef(false);
  const interrupt = useRef<(() => void) | null>(null);
  const surface = useRef<View | null>(null);
  const handlers = useRef({ onChange, onInputFault, onStrokeActive, onStrokeEnd, disabled, aspectAwareInput });
  useEffect(() => { handlers.current = { onChange, onInputFault, onStrokeActive, onStrokeEnd, disabled, aspectAwareInput }; }, [onChange, onInputFault, onStrokeActive, onStrokeEnd, disabled, aspectAwareInput]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const element = surface.current as unknown as HTMLElement;
    if (!element?.addEventListener) return;
    let pointer: number | null = null;
    let frame: number | null = null;
    let bounds: DOMRect;
    const publish = () => { frame = null; handlers.current.onChange(working.current); };
    const flush = () => { if (frame !== null) { cancelAnimationFrame(frame); publish(); } };
    const capture = (event: PointerEvent) => {
      const point = { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height, t: Date.now() };
      if (!inside(point)) { handlers.current.onInputFault?.('interrupted'); activeStroke.current = false; return; }
      if (handlers.current.onInputFault && working.current.reduce((n,s)=>n+s.length,0)>=WRITING_INPUT_LIMITS.maxPoints) {
        handlers.current.onInputFault('overflow'); activeStroke.current=false; return;
      }
      working.current = appendTouchPoint(working.current, point, handlers.current.aspectAwareInput ? bounds.width / bounds.height : 1);
    };
    // Finish the current stroke
    const finish = () => {
      if (pointer === null) return;
      flush(); setDrawing(false); activeStroke.current = false; handlers.current.onStrokeActive?.(false);
      const ended = pointer; pointer = null;
      if (element.hasPointerCapture(ended)) element.releasePointerCapture(ended);
      handlers.current.onStrokeEnd?.(working.current);
    };
    const down = (event: PointerEvent) => {
      if (pointer !== null) {
        if (!handlers.current.aspectAwareInput) { handlers.current.onInputFault?.('interrupted'); finish(); }
        return;
      }
      if (handlers.current.disabled || !event.isPrimary || event.button !== 0) return;
      if (working.current.reduce((n, stroke) => n + stroke.length, 0) >= WRITING_INPUT_LIMITS.maxPoints) { handlers.current.onInputFault?.('overflow'); return; }
      event.preventDefault(); bounds = element.getBoundingClientRect();
      const point = { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height, t: Date.now() };
      if (!inside(point)) return;
      pointer = event.pointerId; setDrawing(true); activeStroke.current = true; handlers.current.onStrokeActive?.(true);
      element.setPointerCapture(pointer);
      working.current = [...working.current, [point]];
      publish();
    };
    const movePointer = (event: PointerEvent) => {
      if (event.pointerId !== pointer || !activeStroke.current || handlers.current.disabled) return;
      event.preventDefault();
      const samples = event.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length ? samples : [event]) { if (activeStroke.current) capture(sample); }
      if (frame === null) frame = requestAnimationFrame(publish);
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pointer) return;
      if (event.type !== 'pointerup') handlers.current.onInputFault?.('interrupted');
      if (event.type === 'pointerup' && activeStroke.current && !handlers.current.disabled) { capture(event); if (frame === null) frame = requestAnimationFrame(publish); }
      finish();
    };

    const cancel = () => {
      if (pointer === null) return;
      handlers.current.onInputFault?.('interrupted');
      finish();
    };
    interrupt.current = cancel;
    // Pointer handlers own the ink. Stop fast strokes from initiating a browser
    // fling that consumes the next tap on the toolbar.
    const preventGesture = (event: TouchEvent) => {
      if (!handlers.current.disabled && event.cancelable) event.preventDefault();
    };
    element.addEventListener('touchstart', preventGesture, { passive: false });
    window.addEventListener('blur', cancel);
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointermove', movePointer);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('lostpointercapture', up);
    return () => {
      interrupt.current = null;
      element.removeEventListener('touchstart', preventGesture);
      window.removeEventListener('blur', cancel);
      if (frame !== null) cancelAnimationFrame(frame);
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointermove', movePointer);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('lostpointercapture', up);
    };
  }, []);
  useEffect(() => { if (!activeStroke.current || !strokes.length) working.current = strokes; if (!strokes.length) activeStroke.current = false; }, [strokes]);
  /*Normalizes coordinates*/
  const touchPointFromEvent = useCallback((event: GestureResponderEvent) => ({ x: event.nativeEvent.locationX / size.width, y: event.nativeEvent.locationY / size.height, t: Date.now() }), [size]);
  const begin = (event: GestureResponderEvent) => { const point = touchPointFromEvent(event); activeStroke.current = false; if (disabled || event.nativeEvent.touches?.length > 1 || !inside(point) || working.current.reduce((n, stroke) => n + stroke.length, 0) >= WRITING_INPUT_LIMITS.maxPoints) return; setDrawing(true); activeStroke.current = true; working.current = [...working.current, [point]]; onChange(working.current); };
  const move = (event: GestureResponderEvent) => { const point = touchPointFromEvent(event); if (disabled || !activeStroke.current) return; if (event.nativeEvent.touches?.length > 1) { activeStroke.current = false; return; } if (!inside(point)) { activeStroke.current = false; return; } const next = appendTouchPoint(working.current, point, aspectAwareInput ? size.width / size.height : 1); if (next === working.current) return; working.current = next; onChange(next); };
  return <AccessibilityView
    ref={node => { surface.current = node; if (targetRef) targetRef.current = node; }}
    collapsable={false}
    accessibilityLabel={label ?? "Lugar ng pagsusulat ng Baybayin"}
    onLayout={event => {
      const next = { width: Math.max(1, event.nativeEvent.layout.width), height: Math.max(1, event.nativeEvent.layout.height) };
      if (next.width !== size.width || next.height !== size.height) {
        if (interrupt.current) interrupt.current();
        else if(activeStroke.current) onInputFault?.('interrupted');
        activeStroke.current=false;
      }
      setSize(next);
      onSizeChange?.(next);
    }}
    onMoveShouldSetResponder={() => false}
    onResponderGrant={begin}
    onResponderMove={move}
    onResponderRelease={() => { setDrawing(false); activeStroke.current = false; onStrokeEnd?.(working.current); }}
    onResponderTerminate={() => { setDrawing(false); activeStroke.current = false; onStrokeEnd?.(working.current); }}
    onResponderTerminationRequest={() => false}
    onStartShouldSetResponder={() => Platform.OS !== 'web' && !disabled}
    style={[styles.canvas, !fillHeight && ((() => {
      if (compact) {
        return styles.canvasCompact;
      } else {
        return styles.canvasAspect;
      }
    })()), dense && styles.denseCanvas, fillHeight && styles.fillHeight, Platform.OS === 'web' && ({ touchAction: 'none' } as unknown as ViewStyle)]}
    testID="writing-canvas"
  >
    {children}
    {!drawing && !!practice?.extras.length && <PracticeCues hints={practice} />}
    {hintImage !== undefined && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <GavinoGlyph accessibilityLabel="Malabong gabay para sundan ang simbolo" source={hintImage} style={styles.traceImage} testID="writing-trace-guide" />
    </View>}
    <Svg height="100%" pointerEvents="none" preserveAspectRatio="none" style={StyleSheet.absoluteFill} viewBox="0 0 1000 1000" width="100%">
      {strokes.map((stroke, index) => (
        <InkPath key={index} stroke={stroke} uniform={uniformInk}
          weight={uniformInk ? Math.max(2, Math.min(5, size.height * 0.02)) : compact ? 17 : 13} />
      ))}
    </Svg>
  </AccessibilityView>;
}

const styles = StyleSheet.create({
  canvas: { backgroundColor: '#FFFCF6', borderColor: Colors.border, borderRadius: Radius.lg, borderStyle: 'dashed', borderWidth: 2, minHeight: 220, overflow: 'hidden', position: 'relative', width: '100%' },
  canvasAspect: { aspectRatio: 1.55, minHeight: 250 },
  canvasCompact: { aspectRatio: 1.45, minHeight: 220 },
  fillHeight: { flex: 1, minHeight: 0 },
  denseCanvas: { minHeight: 145 },
  traceImage: { height: '100%', width: '100%', opacity: 0.16 },
});
