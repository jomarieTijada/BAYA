import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { stories, type Page } from '../../../../content/adventureStories';
import { TopicLayout } from '../activity/TopicLayout';
import { ScenarioPicker, scenarios } from './ScenarioPicker';
import { StoryPage } from '../story/StoryPage';
import { StoryNavigation } from '../story/StoryNavigation';
import { AdventureWriting } from './AdventureWriting';

export default function AdventureScreen() {
  const [selected, select] = useState<number | null>(null);
  const [positions, setPositions] = useState<Record<number, number>>({});
  if (selected === null) return <ScenarioPicker positions={positions} onSelect={select} />;
  const index = positions[selected] ?? 0;
  const save = (step: number) => setPositions(previous => ({ ...previous, [selected]: step }));
  return <StoryPlayer number={selected} index={index} onExit={() => select(null)}
    onStep={save} onFinish={() => { save(-1); select(null); }} />;
}

function StoryPlayer({ number, index: saved, onStep, onExit, onFinish }: {
  number: number; index: number; onStep: (index: number) => void; onExit: () => void; onFinish: () => void;
}) {
  const index = Math.max(0, saved);
  const story = stories[number];
  const [name, setName] = useState('');
  useEffect(() => {
    localLearnerService.getActiveLearner()
      .then(profile => setName(profile?.display_name?.trim() ?? ''))
      .catch(() => setName(''));
  }, []);
  const intro = name ? `Ako nga pala si ${name}.` : 'Ako nga pala ang bago mong kaklase.';
  // Each story part gets its own screen, followed by its writing screen.
  const pages: Page[] = story.pages.flatMap(p => p.word ? [{ text: p.text }, p] : [p]);
  const page: Page = pages[index] ?? { text: 'Malapit na ang kuwentong ito.' };
  const last = index >= pages.length - 1;

  const next = () => {
    if (last) onFinish();
    else onStep(index + 1);
  };

  const nextLabel = last ? 'Tapusin' : pages[index + 1]?.word ? 'Isulat ang salita' : 'Susunod';
  const prompt = pages[index + 1];
  const image = page.image ?? prompt?.image;
  if (page.word !== undefined) {
    return <AdventureWriting key={index} word={page.word} answer={page.answer} nextLabel={nextLabel}
      onNext={next} onExit={onExit} />;
  }
  return (
    <TopicLayout
      title={scenarios.find(item => item.story === number)!.title}
      subtitle={story.title}
      currentStep={index + 1}
      totalSteps={pages.length}
      onBack={onExit}
      floatingFooter
      footer={<StoryNavigation
        onPrevious={index > 0 ? () => onStep(index - 1) : undefined}
        onNext={next} isLast={last}
        previousAccessibilityLabel="Nakaraang hakbang"
        nextAccessibilityLabel={nextLabel}
      />}
    >
      <StoryPage
        key={index}
        visualAspectRatio={4 / 3}
        visual={<Image source={image} resizeMode="contain" style={{ width: '100%', height: '100%' }} />}
        headerTitle={story.title}
        content={{
          number: index + 1, totalInDeck: pages.length,
          title: prompt?.word?.toUpperCase() ?? story.title,
          content: page.text.replace('{intro}', () => intro),
          examplesLabel: 'Salitang isusulat',
          examples: prompt?.syllables?.join(' · '),
        }}
      />
    </TopicLayout>
  );
}
