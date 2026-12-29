import { Redirect } from 'expo-router';
import AdventureScreen from '../../presentation/components/learner/adventure/AdventureScreen';

export default function AdventurePreviewRoute() {
  return __DEV__ ? <AdventureScreen /> : <Redirect href="/" />;
}
