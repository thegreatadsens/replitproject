import { Dimensions, PixelRatio } from 'react-native';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const BASE_WIDTH = 390;
const BASE_HEIGHT = 844;

export function scale(size: number): number {
  return Math.round((SCREEN_WIDTH / BASE_WIDTH) * size);
}

export function verticalScale(size: number): number {
  return Math.round((SCREEN_HEIGHT / BASE_HEIGHT) * size);
}

export function moderateScale(size: number, factor = 0.5): number {
  return Math.round(size + (scale(size) - size) * factor);
}

export function ms(size: number, factor = 0.5): number {
  return moderateScale(size, factor);
}

export function fontScale(size: number): number {
  const scaled = moderateScale(size, 0.4);
  const maxFontScaleFactor = PixelRatio.getFontScale();
  return maxFontScaleFactor > 1.3 ? size : scaled;
}

export const sp = fontScale;
