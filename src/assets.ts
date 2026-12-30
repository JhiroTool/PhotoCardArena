import type {ImageSourcePropType} from 'react-native';

/** Bundled sample art for the daily pack. These ship inside the APK. */
export const SAMPLE_ART: Record<string, ImageSourcePropType> = {
  food: require('../assets/samples/food.jpg'),
  cat: require('../assets/samples/cat.jpg'),
  sky: require('../assets/samples/sky.jpg'),
  plant: require('../assets/samples/plant.jpg'),
  city: require('../assets/samples/city.jpg'),
  portrait: require('../assets/samples/portrait.jpg'),
  desk: require('../assets/samples/desk.jpg'),
  street: require('../assets/samples/street.jpg'),
};
