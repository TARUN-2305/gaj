import type { Lang } from '../state/prompts';

/**
 * Tier 4: canned utterances pushed through the identical pipeline, with the
 * kind of confidence values a real recogniser reports. Lets a judge with no
 * microphone (or a blocked one) run the whole hands-free flow.
 */
export interface DemoLine {
  transcript: string;
  confidence: number;
}

export interface DemoScript {
  id: string;
  title: string;
  lines: DemoLine[];
}

const l = (transcript: string, confidence = 0.92): DemoLine => ({ transcript, confidence });

export const DEMO_SCRIPTS: Record<Lang, DemoScript[]> = {
  'hi-IN': [
    {
      id: 'hi-capture',
      title: 'Naap lena (Hinglish)',
      lines: [
        l('Meera didi, blouse', 0.94),
        l('lambai pandrah, chhaati chhiyaasi', 0.9),
        l('chhaati chhattis', 0.91),
        l('kamar trees, bazu teen-cha', 0.88),
        l('gala saat, aastin kohni tak', 0.86),
        l('ho gaya', 0.95),
        l('kamar galat, battees', 0.9),
        l('haan', 0.96),
      ],
    },
    {
      id: 'hi-order',
      title: 'Order (after saving)',
      lines: [l('do blouse, trial budhwar, delivery agle shanivaar', 0.9), l('haan theek hai', 0.95)],
    },
    {
      id: 'hi-retrieve',
      title: 'Naap sunao',
      lines: [
        l('Sunita didi ka blouse naap sunao', 0.92),
        l('Kolar wali', 0.9),
        l('pichhla naap sunao', 0.93),
      ],
    },
    {
      id: 'hi-unsure',
      title: 'Low confidence',
      lines: [l('chhaati chhattis', 0.45)],
    },
  ],
  'kn-IN': [
    {
      id: 'kn-capture',
      title: 'Alate (Kanglish)',
      lines: [
        l('Lakshmi akka, ravike', 0.94),
        l('uddha hadinaidu, ede embattaaru', 0.9),
        l('ede moovattaaru kaalu', 0.91),
        l('sonta moovattu, tolu hanneradu', 0.88),
        l('kuttige elu, tolu monakai tanaka', 0.86),
        l('aaytu', 0.95),
        l('sonta tappu, moovatteradu', 0.9),
        l('haudu', 0.96),
      ],
    },
    {
      id: 'kn-capture-script',
      title: 'ಅಳತೆ (ಕನ್ನಡ ಲಿಪಿ)',
      lines: [
        l('ಗೀತಾ ಅಕ್ಕ, ರವಿಕೆ', 0.93),
        l('ಉದ್ದ ಹದಿನಾರು, ಎದೆ ಮೂವತ್ತೆಂಟೂವರೆ, ಸೊಂಟ ಮೂವತ್ತೆರಡು', 0.9),
        l('ಚೆಸ್ಟ್ ಸರಿ, ಸ್ಲೀವ್ 11 ಕಾಲು', 0.87),
        l('ಆಯ್ತು', 0.95),
        l('ಸರಿ', 0.96),
      ],
    },
    {
      id: 'kn-order',
      title: 'Order (after saving)',
      lines: [l('eradu ravike, trial budhavaara, delivery mundina shanivaara', 0.9), l('sari', 0.95)],
    },
    {
      id: 'kn-retrieve',
      title: 'Alate heli',
      lines: [
        l('Sunita akka ravike alate heli', 0.92),
        l('Kolar', 0.9),
        l('kone alate heli', 0.93),
      ],
    },
  ],
  'en-IN': [
    {
      id: 'en-capture',
      title: 'Measure (English)',
      lines: [
        l('Asha madam, blouse', 0.94),
        l('length fifteen, chest thirty six and a quarter', 0.91),
        l('waist thirty, sleeve twelve', 0.9),
        l('done', 0.96),
        l('waist wrong, thirty one', 0.9),
        l('yes', 0.97),
      ],
    },
    {
      id: 'en-order',
      title: 'Order (after saving)',
      lines: [l('one blouse, trial tomorrow, delivery next saturday', 0.9), l('yes', 0.95)],
    },
    {
      id: 'en-retrieve',
      title: 'Read back',
      lines: [l('read Ramesh shirt measurements', 0.92), l('read the last measurement', 0.93)],
    },
  ],
};
