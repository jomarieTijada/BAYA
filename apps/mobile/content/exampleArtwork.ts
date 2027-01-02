import type { PicturePair } from './characterActivities/picturePairs';
import type { WordId } from './wordLevel';

// Static imports let Metro bundle the same artwork for offline lessons and quizzes.
const illustrations = {
  ARAW: require('../assets/illustrations/examples/araw.png'),
  ASO: require('../assets/illustrations/examples/aso.png'),
  BATA: require('../assets/illustrations/examples/bata.png'),
  DAHON: require('../assets/illustrations/examples/dahon.png'),
  GATAS: require('../assets/illustrations/examples/gatas.png'),
  HALAMAN: require('../assets/illustrations/examples/halaman.png'),
  IBON: require('../assets/illustrations/examples/ibon.png'),
  KAIBIGAN: require('../assets/illustrations/examples/kaibigan.png'),
  LAWA: require('../assets/illustrations/examples/lawa.svg'),
  MATA: require('../assets/illustrations/examples/mata.png'),
  NANAY: require('../assets/illustrations/examples/nanay.png'),
  NGAYON: require('../assets/illustrations/examples/ngayon.png'),
  PANA: require('../assets/illustrations/examples/pana.png'),
  SAPA: require('../assets/illustrations/examples/sapa.svg'),
  TALA: require('../assets/illustrations/examples/tala.png'),
  ULAN: require('../assets/illustrations/examples/ulan.png'),
  WATAWAT: require('../assets/illustrations/examples/watawat.png'),
  YAMAN: require('../assets/illustrations/examples/yaman.png'),
} satisfies Record<WordId | PicturePair['picture'], number>;

export function exampleArtwork(word: string) {
  const key = word.toUpperCase();
  return Object.prototype.hasOwnProperty.call(illustrations, key)
    ? illustrations[key as keyof typeof illustrations]
    : undefined;
}
