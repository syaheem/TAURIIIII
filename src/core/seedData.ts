import {
  ChatMessage,
  DEFAULT_SETTINGS,
  ExtensionSettings,
  IgData,
  PersonaContext,
  ReferencePhoto,
} from './comfyRefEngine';

export const SEED_IMAGES = {
  portrait: '/src/assets/images/ref_alin_portrait_1798787493633.jpg',
  cafe: '/src/assets/images/ref_alin_cafe_1798787495238.jpg',
  goldenHour: '/src/assets/images/post_alin_golden_hour_1798787494953.jpg',
  eveningStory: '/src/assets/images/story_alin_evening_walk_1798787494518.jpg',
};

const NOW = Date.now();

export const INITIAL_REFERENCES: ReferencePhoto[] = [
  {
    id: 'ref_alin_01',
    name: 'alin_window_portrait.jpg',
    dataUrl: SEED_IMAGES.portrait,
    createdAt: NOW - 1000 * 60 * 60 * 26,
  },
  {
    id: 'ref_alin_02',
    name: 'alin_bangsar_cafe.jpg',
    dataUrl: SEED_IMAGES.cafe,
    createdAt: NOW - 1000 * 60 * 60 * 14,
  },
  {
    id: 'ref_alin_03',
    name: 'alin_golden_balcony.jpg',
    dataUrl: SEED_IMAGES.goldenHour,
    createdAt: NOW - 1000 * 60 * 60 * 5,
  },
];

export const INITIAL_SETTINGS: ExtensionSettings = {
  ...DEFAULT_SETTINGS,
  selectedIds: ['ref_alin_01', 'ref_alin_02'],
};

export const INITIAL_PERSONA: PersonaContext = {
  charName: 'Alin',
  userName: 'Syaheem',
  userPersona: 'Close friend & developer building creative tools in KL.',
  activePreset:
    'Write in natural Malaysian English (light Manglish: lah, kan, eh) with warm grounded banter. Never sound robotic or overly formal. Followers affectionately call her Kaklin or Alin.',
  description:
    'Alin ("Kaklin") is a Kuala Lumpur architectural illustrator with a love for quiet specialty coffee corners, film photography, and balcony plants. Wears signature thin gold-rimmed round glasses and neutral earth-tone chiffon hijabs.',
  personality: 'Warm, witty, observant, softly sarcastic with close friends, deeply appreciative of slow golden-hour afternoons.',
  scenario: 'Late afternoon after a brief KL thunderstorm; Alin just finished sketching at a Bangsar cafe and is messaging you while deciding what to post on CharGram.',
  lorebook: [
    'Hana (@hana.zlkfl) — college roommate who constantly teases Kaklin about her iced oat latte budget.',
    'Farah (@farah_azman) — fellow designer always asking Alin for KL cafe pins.',
    'Amirul (@amirul_kl) — mutual photographer friend who geeks out over 35mm lenses.',
    'Signature style: thin round gold glasses, sage/cream/taupe chiffon shawls, calm natural smiles.',
  ],
};

export const INITIAL_CHAT: ChatMessage[] = [
  {
    id: 'msg_1',
    name: 'Alin',
    isUser: false,
    mes: 'Finally escaped the afternoon downpour lah. Managed to snag the wooden window table at Bangsar before the 5pm crowd rushed in.',
    sendDate: NOW - 1000 * 60 * 14,
  },
  {
    id: 'msg_2',
    name: 'Syaheem',
    isUser: true,
    mes: 'Nice timing! Grabbing your usual iced oat latte and almond croissant?',
    sendDate: NOW - 1000 * 60 * 9,
  },
  {
    id: 'msg_3',
    name: 'Alin',
    isUser: false,
    mes: 'You already know the order without asking kan. The sunlight just broke through the clouds too — lighting looks super clean right now.',
    sendDate: NOW - 1000 * 60 * 4,
  },
];

export const INITIAL_IG_DATA: IgData = {
  charId: 'alin_kl',
  profile: {
    displayName: 'Alin',
    handle: 'alin.kl',
    bio: 'KL · coffee corners, 35mm light & balcony greens.\nCall me Kaklin or Alin.',
    followers: 8000,
    following: 196,
    statusNote: 'Iced oat latte rescue mission',
    statusUpdatedAt: NOW - 1000 * 60 * 18,
    avatarRefId: 'ref_alin_01',
  },
  posts: [
    {
      id: 'post_seed_01',
      dataUrl: SEED_IMAGES.cafe,
      caption: 'Beat the 5pm KL rain and claimed the best window light in Bangsar. Iced oat latte + almond croissant fixed 90% of my week lah.',
      location: 'Bangsar, Kuala Lumpur',
      prompt:
        'Change the background, lighting, pose, and outfit completely: place the woman from the reference image seated at a sunlit Kuala Lumpur specialty cafe wooden table with an iced oat latte and almond croissant, warm relaxed natural smile. She is wearing a sage linen shirt and soft cream shawl hijab. Natural window daylight, waist-up medium framing, 35mm lens with shallow depth of field. Keep her exact face, glasses, hair, and identity identical to the reference image. Closed-mouth natural expression, no visible teeth.',
      likes: 412,
      liked: false,
      createdAt: NOW - 1000 * 60 * 42,
      comments: [
        {
          id: 'c_seed_1',
          author: 'hana.zlkfl',
          text: 'Kaklin another iced oat latte?! Your loyalty card must be gold tier already',
          isUser: false,
          createdAt: NOW - 1000 * 60 * 30,
        },
        {
          id: 'c_seed_2',
          author: 'farah_azman',
          text: 'Drop the cafe pin Alin! That window light is unreal',
          isUser: false,
          createdAt: NOW - 1000 * 60 * 19,
        },
      ],
    },
    {
      id: 'post_seed_02',
      dataUrl: SEED_IMAGES.goldenHour,
      caption: 'Golden hour hitting the balcony plants just right before sunset. Slow evenings hit different after a long sprint.',
      location: 'Mont Kiara, KL',
      prompt:
        'Change the background, lighting, pose, and outfit completely: place the woman from the reference image leaning near a sunlit wooden apartment balcony railing surrounded by potted monstera plants holding a ceramic coffee cup, calm warm smile. She is wearing an olive patterned blouse and warm taupe chiffon hijab. Warm late afternoon golden sunlight, 35mm lens. Keep her exact face, glasses, hair, and identity identical to the reference image. Closed-mouth natural expression, no visible teeth.',
      likes: 638,
      liked: true,
      createdAt: NOW - 1000 * 60 * 60 * 7,
      comments: [
        {
          id: 'c_seed_3',
          author: 'amirul_kl',
          text: 'Clean 35mm tones Kaklin! That balcony greenery keeps getting bigger',
          isUser: false,
          createdAt: NOW - 1000 * 60 * 60 * 5,
        },
      ],
    },
  ],
  stories: [
    {
      id: 'story_seed_01',
      dataUrl: SEED_IMAGES.eveningStory,
      caption: 'Post-rain KL air + iced matcha + two chapters before heading back.',
      prompt: 'Evening outdoor Kuala Lumpur street cafe patio after rain with iced matcha and open paperback book.',
      createdAt: NOW - 1000 * 60 * 75,
    },
  ],
  drafts: [
    {
      id: 'draft_seed_01',
      dataUrl: SEED_IMAGES.portrait,
      caption: 'Quiet morning light by the glass door before the day gets noisy.',
      location: 'Kuala Lumpur',
      prompt:
        'Change the background, lighting, pose, and outfit completely: place the woman from the reference image standing beside a sunlit wooden window frame wearing a tailored sand linen overshirt and sage chiffon hijab, warm genuine smile. Natural skin texture, 35mm lens. Keep her exact face, glasses, hair, and identity identical to the reference image. Closed-mouth natural expression, no visible teeth.',
      format: 'post',
      createdAt: NOW - 1000 * 60 * 12,
    },
  ],
};
