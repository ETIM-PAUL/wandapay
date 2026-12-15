import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { qrMatrix, qrPath } from './qr';

/** A QR code, drawn dark on white with the quiet border scanners need. */
export function QrCode({ value, size = 240 }: { value: string; size?: number }) {
  const { path, cells } = useMemo(() => {
    const matrix = qrMatrix(value);
    return { path: qrPath(matrix), cells: matrix.length };
  }, [value]);
  const border = 2;
  return (
    <View
      style={{ width: size, height: size, alignSelf: 'center' }}
      accessibilityLabel="Payment QR code"
    >
      <Svg
        width={size}
        height={size}
        viewBox={`${-border} ${-border} ${cells + border * 2} ${cells + border * 2}`}
      >
        <Rect
          x={-border}
          y={-border}
          width={cells + border * 2}
          height={cells + border * 2}
          fill="#ffffff"
        />
        <Path d={path} fill="#000000" />
      </Svg>
    </View>
  );
}
