import { useEffect, useState } from 'react';
import { localLearnerService } from '../../database/services/localLearnerService';
import { Image, ScrollView, Text, useWindowDimensions, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { WritingCanvas } from '../../components/learner/writing/WritingCanvas';
import { WritingToolbar } from '../../components/learner/writing/WritingToolbar';
import { BayaWritingGuide } from '../../components/learner/writing/BayaWritingGuide';
import { ConfidenceCard } from '../../components/learner/writing/ConfidenceCard';
import { AppButton } from '../../components/ui/AppButton';
import { Colors, Radius, Spacing } from '../../constants/theme';
import type { StrokeData } from '../../content/writingEngine';

type Page = { text: string; word?: string; answer?: string; syllables?: string[]; image?: ImageSourcePropType };

const stories: { title: string; pages: Page[] }[] = [
  { title: 'Ang Paggising', pages: [
    { text: 'Ikaw ay nagising ng maaga para maghanda na pumasok sa paaralan. Pagkagising mo, nagligpit ka ng iyong pinaghigaan.', word: 'higaan', syllables: ['HI', 'GA', 'AN'], answer: 'ᜑᜒᜄᜀᜈ᜔', image: require('../../assets/adventure/s1a.png') },
    { text: 'Lumuhod ka sa tabi ng iyong kama para magdasal. Ipinasalamat mo sa Diyos ang lahat ng biyaya na kaniyang ibinigay at humingi ka ng gabay para sa araw na ito.', word: 'dasal', syllables: ['DA', 'SAL'], answer: 'ᜇᜐᜎ᜔', image: require('../../assets/adventure/s1b.png') },
    { text: 'Pagkatapos mong magdasal, lumabas ka ng iyong kwarto para kumain ng agahan. Binati mo ng magandang umaga ang iyong mga magulang.\n\nIkaw: “Magandang umaga po Inay! Magandang umaga din po sa inyo Itay!”\nTatay: “Magandang umaga din sayo anak! Halika at umupo ka na sa hapagkainan. Maraming iniluto ang iyong Inay para sa ating agahan.”\n\nIkaw ay nagdasal at nagpasalamat sa Diyos bago kumain.\n\nIkaw: “Masarap po ang luto niyo Inay!”\nInay: “Masaya ako nagustuhan mo ang luto ko. Dalian mo para makapaghanda ka nang umalis.”\n\nNang matapos kang kumain, dumeretso ka na naligo at nagsipilyo. Pagkatapos ay nagbihis ka ng iyong uniporme at binitbit ang iyong mga gamit. Nagpaalam ka sa iyong mga magulang at naglakad na papunta sa paaralan.', image: require('../../assets/adventure/s1c.png') },
    { text: 'Ipinakita mo ang sipag nang iligpit mo ang iyong higaan pagkagising.', word: 'sipag', syllables: ['SI', 'PAG'], answer: 'ᜐᜒᜉᜄ᜔', image: require('../../assets/adventure/s1a.png') },
    { text: 'Ipinakita mo ang pananalig nang magdasal ka at magpasalamat sa Diyos.', word: 'pananalig', syllables: ['PA', 'NA', 'NA', 'LIG'], answer: 'ᜉᜈᜈᜎᜒᜄ᜔', image: require('../../assets/adventure/s1b.png') },
    { text: 'Ipinakita mo ang galang nang batiin mo at gumamit ng “po” sa iyong mga magulang.', word: 'galang', syllables: ['GA', 'LANG'], answer: 'ᜄᜎᜅ᜔', image: require('../../assets/adventure/s1c.png') },
  ] },
  { title: 'Ang Pag-aaral', pages: [
    { text: 'Pagkarating mo sa paaralan ay umupo ka sa iyong nakatakdang upuan at naghintay para sa guro. Pagkarating ng inyong guro, tumayo ang lahat ng mga mag-aaral upang batiin siya.\n\nBuong klase: “Magandang umaga po Binibining Carmela!”\nBinibining Carmela: “Magandang umaga mga mag-aaral! Maaari na kayong umupo.”', word: 'guro', syllables: ["GU", "RO"], answer: 'ᜄᜓᜇᜓ', image: require('../../assets/adventure/s2a.png') },
    { text: 'Nagsiupuan na kayo at nagsimula nang magturo si Binibining Carmela. Sa kalagitnaan ng pagtuturo ay biglang nagdaldalan at naghalakhakan nang malakas ang isang grupo ng iyong mga kamag-aral sa likod ng silid-aralan. Sinubukan silang sawayin ni Binibining Carmela ngunit ayaw magpaawat ng mga batang ito. Sinubukan mo ring kausapin sila.\n\nIkaw: “Ano ba naman kayo! Hindi niyo ba alam kung gaano kapagod ang ating guro para lang makapaghanda ng aralin natin, tapos dadagdagan niyo pa ang kanyang problema!”\n\nNang makita nila ang pagod na magandang mukha ni Binibining Carmela, bigla silang nahiya sa kanilang nagawa at humingi ng paumanhin.\n\nPasaway 1: “Pasensya na po, Binibining Carmela. Hindi po namin akalain na namumuro na pala kami.”\nPasaway 2: “Humihingi po kami ng paumanhin. Hindi na po ito mauulit.”\nBinibining Carmela: “Basta ang importante, natuto na kayo. Ngayon, bumalik na tayo sa ating aralin.”\n\nNagpatuloy si Binibining Carmela sa kanyang pagtuturo. Hanggang sa matapos ang aralin, wala nang nag-ingay na mag-aaral.', word: 'aral', syllables: ["A", "RAL"], answer: 'ᜀᜇᜎ᜔', image: require('../../assets/adventure/s2b.png') },
    { text: 'Ipinakita mo ang tapang nang sawayin mo ang maiingay mong kamag-aral.', word: 'tapang', syllables: ["TA", "PANG"], answer: 'ᜆᜉᜅ᜔', image: require('../../assets/adventure/s2b.png') },
    { text: 'Nakita mo ang paghingi ng tawad at pagpapatawad sa inyong silid-aralan.', word: 'tawad', syllables: ["TA", "WAD"], answer: 'ᜆᜏᜇ᜔', image: require('../../assets/adventure/s2b.png') },
    { text: 'Ipinakita mo ang galang nang tumayo ka at batiin ang iyong guro.', word: 'galang', syllables: ["GA", "LANG"], answer: 'ᜄᜎᜅ᜔', image: require('../../assets/adventure/s2a.png') },
  ] },
  { title: 'Ang Tanghalian', pages: [
    { text: 'Oras na ng tanghalian kaya ikaw at ang iyong mga kaibigan ay pumunta sa kantina. Habang inilalabas mo ang iyong baon ay may napansin kang isang batang mag-isang kumakain. Nilapitan mo siya at tinabihan.\n\nIkaw: “Kamusta! Napansin ko na mag-isa ka lang kumakain. Maaari ba akong tumabi at makisabay sa iyo?”\nBata: “Pwede, salamat at sasamahan mo ako!”\nIkaw: “{intro}”\nMae: “Ako naman si Mae. Bagong lipat lang ako dito kaya wala pa akong kaibigan at kakilala.”\nIkaw: “Edi ako na ang una mong kaibigan, Mae!”\nMae: “Talaga ba? Masaya ako!”', word: 'kaibigan', syllables: ["KA", "I", "BI", "GAN"], answer: 'ᜃᜁᜊᜒᜄᜈ᜔', image: require('../../assets/adventure/s3a.png') },
    { text: 'Inilabas ninyo ni Mae ang inyong mga baon.\n\nMae: “Ang bango naman ng iyong baon!”\nIkaw: “Salamat! Gawa ito ng aking mga magulang! Si Nanay Luisa ang nagluto at si Tatay Scott naman ang naglalambing kay Nanay para mas matamis daw ang ulam. Nakakakilig talaga ang aking mga magulang!”\nMae: “Baon ko naman ang paborito kong Carbonara! Kaunti lang ang ipinalagay kong bawang kasi hindi ako mahilig dun eh.”', word: 'baon', syllables: ["BA", "ON"], answer: 'ᜊᜂᜈ᜔', image: require('../../assets/adventure/s3b.png') },
    { text: 'Ikaw: “Napakagandang araw pala ang meron tayo ngayon! Parehong masarap ang ulam natin at kakainin ito kasama ang bago kong kaibigan. Masaya ako nakilala kita!”\nMae: “Ako din! Halina’t magdasal at magpasalamat sa Diyos bago tayo kumain.”\n\nKumain kayo at nagkwentuhan hanggang matapos ang tanghalian.', image: require('../../assets/adventure/s3c.png') },
    { text: 'Ipinakita mo ang kapwa nang lapitan at samahan mo si Mae.', word: 'kapwa', syllables: ["KAP", "WA"], answer: 'ᜃᜉ᜔ᜏ', image: require('../../assets/adventure/s3a.png') },
    { text: 'Ipinakita mo ang bait nang kaibiganin mo ang bagong lipat.', word: 'bait', syllables: ["BA", "IT"], answer: 'ᜊᜁᜆ᜔', image: require('../../assets/adventure/s3a.png') },
    { text: 'Ipinakita ninyo ang salamat nang magpasalamat kayo sa Diyos bago kumain.', word: 'salamat', syllables: ["SA", "LA", "MAT"], answer: 'ᜐᜎᜋᜆ᜔', image: require('../../assets/adventure/s3c.png') },
  ] },
  { title: 'Takdang-aralin', pages: [
    { text: 'Nakauwi ka na at kailangan mong gawin ang iyong mga takdang-aralin bago ka makapaglaro. Habang nagsusulat ka sa iyong silid ay nahagip ng iyong mga mata ang ilan sa mga laruan mo. Saglit lang, sabi mo sa iyong sarili. Marami ka pa namang oras, pwede mo silang gawin mamaya o ipagpabukas. Hindi mo namalayang nakatayo ka na pala at hawak mo na ang iyong laruan. Wala namang mawawala kung magsisimula ka nang maglaro.', word: 'laro', syllables: ["LA", "RO"], answer: 'ᜎᜇᜓ', image: require('../../assets/adventure/s4a.png') },
    { text: 'Tatay: “Aking pamilya! Nakauwi na ako!”\n\nNarinig mong nakauwi na ang iyong tatay. Naalala mo kung gaano kahirap magtrabaho araw-araw ang iyong tatay para lang mabigyan kayo ng komportableng buhay. Marami siyang tiniis para mabuhay kayo.', word: 'tatay', syllables: ["TA", "TAY"], answer: 'ᜆᜆᜌ᜔', image: require('../../assets/adventure/s4b.png') },
    { text: 'Naalala mo rin ang iyong nanay na walang tigil sa pag-aasikaso sa iyo at sa bahay. Pareho silang nagsisikap para sa kapakanan mo. Kung inuna nila ang kanilang libangan at luho bago ang responsibilidad, may mararating ba sila?\n\nIbinaba mo ang iyong mga laruan at ipinagpatuloy ang iyong takdang-aralin. Uunahin mo muna ang mas mahahalagang bagay dahil may responsibilidad ka at kailangan mo ng disiplina.', image: require('../../assets/adventure/s4c.png') },
    { text: 'Ipinakita ng iyong tatay ang tiis para sa inyong pamilya.', word: 'tiis', syllables: ["TI", "IS"], answer: 'ᜆᜒᜁᜐ᜔', image: require('../../assets/adventure/s4b.png') },
    { text: 'Ipinakita mo ang tiyaga nang ipagpatuloy mo ang iyong takdang-aralin.', word: 'tiyaga', syllables: ["TI", "YA", "GA"], answer: 'ᜆᜒᜌᜄ', image: require('../../assets/adventure/s4c.png') },
    { text: 'Ginawa mo ang iyong tungkulin bago maglaro.', word: 'tungkulin', syllables: ["TUNG", "KU", "LIN"], answer: 'ᜆᜓᜅ᜔ᜃᜓᜎᜒᜈ᜔', image: require('../../assets/adventure/s4c.png') },
  ] },
  { title: 'Paghahanda Bago Matulog', pages: [
    { text: 'Natapos ka na sa iyong mga takdang-aralin. Nakapaglaro ka na, nakakain ng hapunan at nagawa ang mga gawaing bahay. Oras na para maghanda para bukas. Inihanda mo ang mga gamit pang-aralin, nilinis at pinaitim ang iyong sapatos, at plinantsa at isinampay ang iyong uniporme. Nakapagsipilyo ka na at nasa kama. Binisita ka ng iyong mga magulang bago ka matulog.\n\nTatay: “Matulog ka nang mahimbing, anak.”\nNanay: “Mahal na mahal ka namin.”', word: 'nanay', syllables: ["NA", "NAY"], answer: 'ᜈᜈᜌ᜔', image: require('../../assets/adventure/s5a.png') },
    { text: 'Ikaw: “Mahal na mahal ko rin po kayo, Inay at Itay!”\n\nNagdasal ka at nagpasalamat sa Panginoon. Pagkatapos ay ipinikit mo ang iyong mga mata.', word: 'tulog', syllables: ["TU", "LOG"], answer: 'ᜆᜓᜎᜓᜄ᜔', image: require('../../assets/adventure/s5b.png') },
    { text: 'Ipinakita mo ang handa nang ayusin mo ang iyong mga gamit para bukas.', word: 'handa', syllables: ["HAN", "DA"], answer: 'ᜑᜈ᜔ᜇ', image: require('../../assets/adventure/s5a.png') },
    { text: 'Ipinakita mo ang linis nang linisin mo ang iyong sapatos at magsipilyo.', word: 'linis', syllables: ["LI", "NIS"], answer: 'ᜎᜒᜈᜒᜐ᜔', image: require('../../assets/adventure/s5a.png') },
    { text: 'Ipinakita ng inyong pamilya ang mahal sa isa’t isa bago matulog.', word: 'mahal', syllables: ["MA", "HAL"], answer: 'ᜋᜑᜎ᜔', image: require('../../assets/adventure/s5a.png') },
  ] },
];

const background = { backgroundColor: '#FFF9EE' };
const content = { padding: Spacing.md, gap: Spacing.md, width: '100%' as const, maxWidth: 1100, alignSelf: 'center' as const };
const card = { backgroundColor: Colors.surface, borderColor: Colors.border, borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.md, gap: Spacing.sm };
const center = { textAlign: 'center' as const };
const heading = { fontSize: 22, fontWeight: 'bold' as const, color: Colors.textPrimary };

export default function AdventureScreen() {
  const [selected, setSelected] = useState<number | null>(null);
  if (selected !== null) return <StoryPlayer number={selected} onExit={() => setSelected(null)} />;
  return (
    <ScrollView style={background} contentContainerStyle={content}>
      <AppButton label="Bumalik" onPress={() => router.replace('/learner/home')} tone="muted" pill />
      <Text style={[heading, center]}>Pumili ng Kuwento</Text>
      <Text style={[center, { color: Colors.textPrimary }]}>Ang Araw ng Isang Mag-aaral</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: Spacing.md }}>
        {stories.map((story, i) => (
          <View key={story.title} style={[card, { width: 190, borderColor: Colors.accent, borderWidth: 2, alignItems: 'center', justifyContent: 'space-between' }]}>
            <Picture source={story.pages[0]?.image} />
            <Text style={[center, { fontSize: 17, fontWeight: 'bold', color: Colors.textPrimary }]}>{story.title}</Text>
            <Text style={{ color: Colors.textPrimary }}>Kuwento {i + 1}</Text>
            <AppButton label="Simulan" onPress={() => setSelected(i)} fullWidth pill />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

// Shows a gray box until the Figma picture is added.
function Picture({ source, height = 150 }: { source?: ImageSourcePropType; height?: number }) {
  if (source) return <Image source={source} resizeMode="contain" style={{ width: '100%', height }} />;
  return <View style={{ width: '100%', height: 150, borderRadius: Radius.xl, backgroundColor: '#EEE7DC' }} />;
}

function StoryPlayer({ number, onExit }: { number: number; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [strokes, setStrokes] = useState<StrokeData>([]);
  const [checked, setChecked] = useState(false);
  const wide = useWindowDimensions().width >= 700;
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
  const clear = () => { setStrokes([]); setChecked(false); };

  const next = () => {
    if (page.word && !checked) { if (strokes.length) setChecked(true); return; }
    if (last) { onExit(); return; }
    setIndex(index + 1); clear();
  };

  return (
    <ScrollView style={background} contentContainerStyle={content}>
      <AppButton label="Mga Kuwento" onPress={onExit} tone="muted" pill />
      <Text style={[heading, center]}>{story.title}</Text>
      <Text style={[center, { color: Colors.textPrimary }]}>Hakbang {index + 1} ng {Math.max(pages.length, 1)}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
        {pages.map((_, i) => <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i <= index ? Colors.accent : Colors.border }} />)}
      </View>
      {!page.word ? (
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: Spacing.md }}>
          <View style={[card, wide && { flex: 1 }]}>
            <Picture source={page.image ?? pages[index + 1]?.image} height={300} />
            <Text style={[center, { fontSize: 18, lineHeight: 28, color: Colors.textPrimary }]}>{page.text.replace('{intro}', () => intro)}</Text>
          </View>
          {pages[index + 1]?.word && (
            <View style={[card, { alignItems: 'center', justifyContent: 'center' }, wide && { flex: 1 }]}>
              <Text style={{ color: Colors.textPrimary }}>Salitang isusulat</Text>
              <Text style={{ fontSize: 40, fontWeight: 'bold', color: Colors.accent }}>{pages[index + 1].word?.toUpperCase()}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {pages[index + 1].syllables?.map((syllable, i) => (
                  <Text key={i} style={{ fontSize: 18, fontWeight: 'bold', padding: 10, borderRadius: 8, backgroundColor: '#FDEFC8', color: Colors.textPrimary }}>{syllable}</Text>
                ))}
              </View>
            </View>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: Spacing.md }}>
          <View style={[card, wide && { flex: 2 }]}>
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: Colors.textPrimary }}>Isulat sa Baybayin: {page.word}</Text>
            <WritingToolbar canEdit={strokes.length > 0} onClear={clear} onUndo={() => { setStrokes(strokes.slice(0, -1)); setChecked(false); }} />
            <WritingCanvas key={index} strokes={strokes} onChange={setStrokes} compact />
            {checked && <Text style={{ fontSize: 40, textAlign: 'center', color: Colors.textPrimary }}>{page.answer}</Text>}
          </View>
          <View style={[card, wide && { flex: 1 }]}>
            {/* TODO: connect handwriting recognition. No accuracy checking yet. */}
            <ConfidenceCard embedded>
              <BayaWritingGuide fillHeight recognition={{ status: 'idle' }} targetClass="A" mascotSize={120} />
            </ConfidenceCard>
          </View>
        </View>
      )}
      <AppButton label={page.word && !checked ? 'Tingnan ang sagot' : last ? 'Tapusin' : pages[index + 1]?.word ? 'Isulat ang salita' : 'Susunod'} onPress={next} fullWidth pill />
    </ScrollView>
  );
}
