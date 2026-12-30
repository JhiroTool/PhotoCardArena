import React from 'react';
import {View, type ViewProps} from 'react-native';

type Point = {x: number; y: number};

type Props = ViewProps & {
  colors: string[];
  start?: Point;
  end?: Point;
  locations?: number[];
};

/**
 * Web-only stand-in for react-native-linear-gradient. Draws the same
 * gradient with CSS so the docs preview shows the real components.
 */
export default function LinearGradient({
  colors,
  start = {x: 0.5, y: 0},
  end = {x: 0.5, y: 1},
  style,
  children,
  ...rest
}: Props): React.JSX.Element {
  const angle =
    (Math.atan2(end.x - start.x, -(end.y - start.y)) * 180) / Math.PI + 90;
  return (
    <View
      {...rest}
      style={[
        style,
        {
          backgroundImage: `linear-gradient(${angle}deg, ${colors.join(', ')})`,
        } as object,
      ]}>
      {children}
    </View>
  );
}
