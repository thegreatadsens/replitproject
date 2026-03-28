import { Dimensions, PixelRatio } from 'react-native';
import { RFValue } from 'react-native-responsive-fontsize';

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

/**
 * Responsive font size using react-native-responsive-fontsize.
 * Scales relative to the screen height so fonts look proportional across
 * tablets, phones, and foldables. Caps at 1.3× system font scale to respect
 * accessibility settings.
 */
export function sp(size: number): number {
  const maxFontScaleFactor = PixelRatio.getFontScale();
  const base = maxFontScaleFactor > 1.3 ? size : RFValue(size, BASE_HEIGHT);
  return Math.round(base);
}

export { RFValue };
