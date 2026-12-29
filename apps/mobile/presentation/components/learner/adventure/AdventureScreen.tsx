import { useEffect, useState } from 'react';
import { Image } from 'react-native';
import { localLearnerService } from '../../../../application/services/localLearnerService';
import { stories, type Page } from '../../../../content/adventureStories';
import { useLayoutMetrics } from '../../../hooks/useLayoutMetrics';
import { LearnerScreenContainer } from '../LearnerScreenContainer';
import { TopicLayout } from '../activity/TopicLayout';
import { LessonHeader } from '../lessons/LessonHeader';
import { LessonMap } from '../lessons/LessonMap';
import type { LessonItem, LessonTopic } from '../lessons/lessonData';
import { StoryPage } from '../story/StoryPage';
import { StoryNavigation } from '../story/StoryNavigation';
import { AdventureWriting } from './AdventureWriting';

const groups = [
  { id: 'morning', title: 'Umaga at Tanghalian', indices: [0, 1, 2] },
  { id: 'after-school', title: 'Pagkatapos ng Klase', indices: [3, 4] },
];
const storyId = (index: number) => 'story-' + (index + 1);

export default function AdventureScreen() {
  const [selected, setSelected] = useState<number | null>(null);
  const [completed, setCompleted] = useState<string[]>([]);
  if (selected !== null) {
    return <StoryPlayer number={selected} onExit={() => setSelected(null)} onFinish={() => {
      const id = storyId(selected);
      if (!completed.includes(id)) setCompleted([...completed, id]);
      setSelected(null);
    }} />;
  }

  const lessons = groups.map(({ id, title, indices }, i): LessonItem => {
    const topics = indices.map((index): LessonTopic => {
      const done = completed.includes(storyId(index));
      return {
        id: storyId(index), title: stories[index].title, type: 'reading',
        contentAvailable: true, completed: done, status: done ? 'completed' : 'available',
      };
    });
    return { id, title, number: i + 1, topics, status: topics.every(row => row.completed) ? 'completed' : 'current' };
  });
  const open = (id: string) => setSelected(stories.findIndex((_, index) => storyId(index) === id));
  return (
    <LessonMap
      header={<LessonHeader title="Pumili ng Kuwento" subtitle="Ang Araw ng Isang Mag-aaral"
        progressPercentage={Math.round(100 * completed.length / stories.length)} />}
      lessons={lessons}
      onTopicPress={open}
      onContinueLesson={({ topics }) => open((topics.find(row => !row.completed) ?? topics[0]).id)}
    />
  );
}

function StoryPlayer({ number, onExit, onFinish }: { number: number; onExit: () => void; onFinish: () => void }) {
  const [index, setIndex] = useState(0);
  const { short } = useLayoutMetrics();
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
    else setIndex(index + 1);
  };

  const nextLabel = last ? 'Tapusin' : pages[index + 1]?.word ? 'Isulat ang salita' : 'Susunod';
  const prompt = pages[index + 1];
  const image = page.image ?? prompt?.image;
  return (
    <TopicLayout
      title={groups.find(group => group.indices.includes(number))!.title}
      subtitle={story.title}
      currentStep={index + 1}
      totalSteps={pages.length}
      onBack={onExit}
      floatingFooter={!page.word}
      footer={!page.word && <StoryNavigation
        onPrevious={index > 0 ? () => setIndex(index - 1) : undefined}
        onNext={next} isLast={last}
        previousAccessibilityLabel="Nakaraang hakbang"
        nextAccessibilityLabel={nextLabel}
      />}
    >
      {page.word !== undefined ? (
        <LearnerScreenContainer key={index} verticalSpacing={short ? 4 : undefined}>
          <AdventureWriting word={page.word} answer={page.answer} nextLabel={nextLabel} onNext={next} />
        </LearnerScreenContainer>
      ) : (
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
      )}
    </TopicLayout>
  );
}
