import { useLayoutMetrics } from '../../hooks/useLayoutMetrics';
import React from 'react';
import { AppButton as SharedButton } from '../ui/AppButton';
export function AppButton(props: React.ComponentProps<typeof SharedButton>) {
  const { control, body } = useLayoutMetrics();
  return <SharedButton {...props} compact density="compact" style={[props.style, { minHeight: control, paddingVertical: 4 }]} labelStyle={[props.labelStyle, { fontSize: body }]} />;
}
