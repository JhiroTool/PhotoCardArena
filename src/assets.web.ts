import type {ImageSourcePropType} from 'react-native';

/**
 * Browser version of the sample art map. Vite serves the `assets` folder at the
 * site root, so a URL string is enough. The Android app uses assets.ts.
 */
export const SAMPLE_ART: Record<string, ImageSourcePropType> = {
  food: {uri: '/samples/food.jpg'},
  cat: {uri: '/samples/cat.jpg'},
  sky: {uri: '/samples/sky.jpg'},
  plant: {uri: '/samples/plant.jpg'},
  city: {uri: '/samples/city.jpg'},
  portrait: {uri: '/samples/portrait.jpg'},
  desk: {uri: '/samples/desk.jpg'},
  street: {uri: '/samples/street.jpg'},
};
