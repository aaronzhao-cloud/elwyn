/**
 * Christmas Gift Finder — data + recommendation logic.
 *
 * Plain data so the page can be rendered on the server (SEO copy) and the quiz can
 * run entirely in the browser. No network, no account, no payment.
 *
 * To add a gift style: add an entry to GIFT_CATEGORIES (4 budgets × 3 vibes each).
 * To add a budget or recipient: extend GIFT_BUDGETS / GIFT_RECIPIENTS.
 */

export type GiftCategoryKey = 'cozy' | 'tech' | 'experience' | 'style' | 'hobby' | 'treats';
export type GiftBudgetKey = 'under25' | '25to50' | '50to100' | 'over100';
export type GiftVibeKey = 'practical' | 'sentimental' | 'playful';
export type RecipientKey = 'partner' | 'parent' | 'friend' | 'coworker' | 'teen' | 'anyone';

export interface GiftIdea {
  name: string;
  why: string;
  vibe: GiftVibeKey;
}

export interface GiftCategory {
  key: GiftCategoryKey;
  name: string;
  /** Short line shown on the result card. */
  tagline: string;
  /** Option text for question 2 ("What would they most enjoy on a free weekend?"). */
  option: string;
  /** Another gift style to show as a backup idea. */
  backup: GiftCategoryKey;
  /** ideas[budget] — exactly one idea per vibe. */
  ideas: Record<GiftBudgetKey, GiftIdea[]>;
}

export interface GiftBudget {
  key: GiftBudgetKey;
  label: string;
}

export interface GiftVibe {
  key: GiftVibeKey;
  label: string;
}

export interface GiftRecipient {
  key: RecipientKey;
  label: string;
  /** Personal "make it special" tip for this recipient. */
  tip: string;
}

export interface GiftFinderAnswers {
  recipient: RecipientKey;
  category: GiftCategoryKey;
  budget: GiftBudgetKey;
  vibe: GiftVibeKey;
}

export interface GiftRecommendation {
  category: GiftCategory;
  recipient: GiftRecipient;
  budget: GiftBudget;
  vibe: GiftVibe;
  /** The idea matching the chosen vibe. */
  top: GiftIdea;
  /** The other two ideas for this style + budget. */
  others: GiftIdea[];
  /** One idea from another gift style, same budget. */
  backup: { category: GiftCategory; idea: GiftIdea };
  tip: string;
}

export const GIFT_RECIPIENTS: GiftRecipient[] = [
  {
    key: 'partner',
    label: 'Partner',
    tip: 'Pair it with a handwritten note about a memory only the two of you share.',
  },
  {
    key: 'parent',
    label: 'Parent or in-law',
    tip: 'Add a printed photo of you together — it is often the part they keep for years.',
  },
  {
    key: 'friend',
    label: 'Sibling or friend',
    tip: 'Make it a shared plan: set a date to use the gift together.',
  },
  {
    key: 'coworker',
    label: 'Coworker',
    tip: 'Keep it simple and neutral — nice packaging and a short card go a long way.',
  },
  {
    key: 'teen',
    label: 'Teen or young adult',
    tip: 'Keep the receipt tucked inside, in case they want to swap the colour or size.',
  },
  {
    key: 'anyone',
    label: 'Secret Santa / anyone',
    tip: 'Add a handwritten card so it feels personal, even for someone you do not know well.',
  },
];

export const GIFT_BUDGETS: GiftBudget[] = [
  { key: 'under25', label: 'Under $25' },
  { key: '25to50', label: '$25 – $50' },
  { key: '50to100', label: '$50 – $100' },
  { key: 'over100', label: 'Over $100' },
];

export const GIFT_VIBES: GiftVibe[] = [
  { key: 'practical', label: 'Something genuinely useful' },
  { key: 'sentimental', label: 'Something warm and meaningful' },
  { key: 'playful', label: 'Something fun and surprising' },
];

export const GIFT_CATEGORIES: GiftCategory[] = [
  {
    key: 'cozy',
    name: 'Cozy & Comfort',
    tagline: 'They love a home that feels warm and calm.',
    option: 'Staying in with a blanket and a hot drink',
    backup: 'treats',
    ideas: {
      under25: [
        {
          name: 'A thick fleece throw blanket',
          why: 'Warm, washable and used almost every evening on the sofa.',
          vibe: 'practical',
        },
        {
          name: 'A photo mug printed with a favourite memory',
          why: 'Makes the first hot drink of the morning feel personal.',
          vibe: 'sentimental',
        },
        {
          name: 'A hot-chocolate gift set with marshmallows',
          why: 'Turns a cold evening into a little ritual.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A heated throw blanket',
          why: 'Warm from the first minute without turning up the heating.',
          vibe: 'practical',
        },
        {
          name: 'A personalised cushion with a photo you both love',
          why: 'Puts a shared memory right on the sofa.',
          vibe: 'sentimental',
        },
        {
          name: 'A candle gift set with three winter scents',
          why: 'A simple way to make the room feel like Christmas.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A cotton waffle bathrobe',
          why: 'An upgrade to the robe they already wear every night.',
          vibe: 'practical',
        },
        {
          name: 'A custom star map of a meaningful night',
          why: 'A quiet, personal print for the bedroom wall.',
          vibe: 'sentimental',
        },
        {
          name: 'A luxury hot-chocolate and mulled-spice hamper',
          why: 'For someone who treats December evenings like an occasion.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'A premium bedding set or silk pillowcases',
          why: 'A comfort upgrade they would never buy for themselves.',
          vibe: 'practical',
        },
        {
          name: 'A framed hand-drawn illustration of their home',
          why: 'A one-of-a-kind piece from an independent artist.',
          vibe: 'sentimental',
        },
        {
          name: 'A cashmere robe or luxury loungewear set',
          why: 'Feels like a hotel every time they put it on.',
          vibe: 'playful',
        },
      ],
    },
  },
  {
    key: 'tech',
    name: 'Tech & Gadgets',
    tagline: 'New gear makes their eyes light up.',
    option: 'Trying out a new gadget',
    backup: 'hobby',
    ideas: {
      under25: [
        {
          name: 'A braided USB-C charging cable (2 m)',
          why: 'Longer, tougher and one of the most useful things in any bag.',
          vibe: 'practical',
        },
        {
          name: 'A personalised phone case with a photo or initials',
          why: 'Everyday tech with something personal on it.',
          vibe: 'sentimental',
        },
        {
          name: 'A pocket retro mini game console',
          why: 'A small toy that keeps them entertained on the commute.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A 10,000 mAh power bank',
          why: 'A full phone charge for the days they forget to plug in.',
          vibe: 'practical',
        },
        {
          name: 'A digital photo keychain loaded with family photos',
          why: 'A tiny screen of familiar faces on their keys.',
          vibe: 'sentimental',
        },
        {
          name: 'A compact Bluetooth speaker',
          why: 'Good sound for the kitchen, the shower or a picnic.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A wireless charging stand for phone and earbuds',
          why: 'Ends the nightly hunt for the right cable.',
          vibe: 'practical',
        },
        {
          name: 'A Wi-Fi digital photo frame for the photos you send',
          why: 'You can add new family photos from anywhere.',
          vibe: 'sentimental',
        },
        {
          name: 'A mini projector for movie nights',
          why: 'Turns a blank wall into a cinema for two.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'Noise-cancelling wireless earbuds',
          why: 'Makes commutes, flights and open offices noticeably calmer.',
          vibe: 'practical',
        },
        {
          name: 'An instant camera with a few packs of film',
          why: 'Prints memories on the spot, straight onto the fridge.',
          vibe: 'sentimental',
        },
        {
          name: 'A VR headset or a retro arcade mini cabinet',
          why: 'A big, memorable gift that everyone wants a turn with.',
          vibe: 'playful',
        },
      ],
    },
  },
  {
    key: 'experience',
    name: 'Experiences & Outings',
    tagline: 'They would rather make a memory than collect more stuff.',
    option: 'Heading out somewhere new',
    backup: 'style',
    ideas: {
      under25: [
        {
          name: 'A cinema gift card for two',
          why: 'A night out that is already paid for.',
          vibe: 'practical',
        },
        {
          name: 'A “12 dates” jar with twelve planned outings on paper slips',
          why: 'Cheap to make and remembered for the whole year.',
          vibe: 'sentimental',
        },
        {
          name: 'A board-game café voucher for an evening',
          why: 'A fun, low-pressure outing for friends or a partner.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A restaurant voucher for somewhere they want to try',
          why: 'A meal out with no argument about the bill.',
          vibe: 'practical',
        },
        {
          name: 'A printed photo book of your favourite trips together',
          why: 'A memory they can hold and flick through.',
          vibe: 'sentimental',
        },
        {
          name: 'A cooking class or cocktail workshop',
          why: 'They learn something new and come home with a story.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A spa or massage voucher',
          why: 'A paid-for hour of doing absolutely nothing.',
          vibe: 'practical',
        },
        {
          name: 'Two tickets to a concert, play or comedy show they love',
          why: 'An evening they will talk about for months.',
          vibe: 'sentimental',
        },
        {
          name: 'Aquarium or theme-park tickets for two',
          why: 'A day out that feels like being a kid again.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'A night in a cosy hotel or cabin nearby',
          why: 'A short break without the planning or the cost on the night.',
          vibe: 'practical',
        },
        {
          name: 'A guided food tour or wine tasting for two',
          why: 'A slow afternoon of tasting and talking.',
          vibe: 'sentimental',
        },
        {
          name: 'VIP tickets to a concert or a big match',
          why: 'An upgrade they would never pay for themselves.',
          vibe: 'playful',
        },
      ],
    },
  },
  {
    key: 'style',
    name: 'Style & Accessories',
    tagline: 'They notice the details — and so will everyone else.',
    option: 'Upgrading their look',
    backup: 'treats',
    ideas: {
      under25: [
        {
          name: 'A warm scarf in a colour they already wear',
          why: 'Wearable, useful and hard to get wrong.',
          vibe: 'practical',
        },
        {
          name: 'A keyring or necklace engraved with a special date or place',
          why: 'A small reminder of somewhere or someone important.',
          vibe: 'sentimental',
        },
        {
          name: 'Novelty socks or a fun phone charm in their favourite theme',
          why: 'A cheap laugh that still gets used.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A leather card holder',
          why: 'Slimmer than a wallet and fits in any coat pocket.',
          vibe: 'practical',
        },
        {
          name: 'A bracelet with a message engraved on the inside',
          why: 'Only they know what it says.',
          vibe: 'sentimental',
        },
        {
          name: 'A small crossbody bag in a bold colour',
          why: 'A fun upgrade for weekends out.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A classic leather wallet',
          why: 'A tidy, lasting wallet that feels like a proper upgrade.',
          vibe: 'practical',
        },
        {
          name: 'A personalised pendant or signet ring',
          why: 'Something they can wear every day.',
          vibe: 'sentimental',
        },
        {
          name: 'Statement sunglasses or a patterned silk scarf',
          why: 'A bright accent for their outfit.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'A quality leather backpack or tote bag',
          why: 'Built to last and used most days.',
          vibe: 'practical',
        },
        {
          name: 'A fine piece of jewellery from a small designer',
          why: 'The kind of gift they keep for good.',
          vibe: 'sentimental',
        },
        {
          name: 'A stylish watch with a colourful dial',
          why: 'A head-turner that still tells the time.',
          vibe: 'playful',
        },
      ],
    },
  },
  {
    key: 'hobby',
    name: 'Hobbies & Crafts',
    tagline: 'Give them a project they will happily disappear into.',
    option: 'Making something or learning a hobby',
    backup: 'tech',
    ideas: {
      under25: [
        {
          name: 'A sketchbook with a starter pen set',
          why: 'Everything they need to start drawing tonight.',
          vibe: 'practical',
        },
        {
          name: 'A custom bookplate stamp with their name',
          why: 'Marks every book on their shelf as theirs.',
          vibe: 'sentimental',
        },
        {
          name: 'A board game or puzzle for two',
          why: 'An evening of fun for the price of a takeaway.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A cast-iron skillet or a good baking set',
          why: 'A kitchen tool they will reach for for years.',
          vibe: 'practical',
        },
        {
          name: 'A jigsaw puzzle made from a photo of you together',
          why: 'A gift that is finished together and framed after.',
          vibe: 'sentimental',
        },
        {
          name: 'A crochet or embroidery starter kit',
          why: 'A new hobby in a box, with everything they need.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A gardening kit with quality hand tools',
          why: 'Proper tools make every weekend in the garden easier.',
          vibe: 'practical',
        },
        {
          name: 'A custom-printed photo print of a place they love',
          why: 'A piece of art with a story behind it.',
          vibe: 'sentimental',
        },
        {
          name: 'A detailed model kit of a car, plane or ship',
          why: 'An absorbing weekend project with a trophy at the end.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'A quality instrument they have wanted to learn',
          why: 'A real instrument, not a toy, stays with them.',
          vibe: 'practical',
        },
        {
          name: 'A hardcover book of their photos, writing or art',
          why: 'A keepsake that sits on the shelf for years.',
          vibe: 'sentimental',
        },
        {
          name: 'A premium art or paint set with an easel',
          why: 'Everything they need for a serious new project.',
          vibe: 'playful',
        },
      ],
    },
  },
  {
    key: 'treats',
    name: 'Food & Treats',
    tagline: 'The way to their heart is through something delicious.',
    option: 'Hunting down good food and coffee',
    backup: 'cozy',
    ideas: {
      under25: [
        {
          name: 'A bag of specialty coffee beans or a nice tea tin',
          why: 'A daily ritual they will finish to the last drop.',
          vibe: 'practical',
        },
        {
          name: 'A tin of their favourite homemade cookies with a recipe card',
          why: 'The recipe is the real present.',
          vibe: 'sentimental',
        },
        {
          name: 'A mystery snack box from around the world',
          why: 'A taste-test game to play together.',
          vibe: 'playful',
        },
      ],
      '25to50': [
        {
          name: 'A box of good chocolates or a biscuit selection',
          why: 'A safe bet that almost always gets eaten.',
          vibe: 'practical',
        },
        {
          name: 'A picnic basket of their favourite snacks',
          why: 'A note inside says when the picnic is happening.',
          vibe: 'sentimental',
        },
        {
          name: 'A hot-chocolate or coffee tasting kit',
          why: 'A fun side-by-side taste test for two.',
          vibe: 'playful',
        },
      ],
      '50to100': [
        {
          name: 'A specialty coffee or loose-leaf tea gift set',
          why: 'A month of really good mornings.',
          vibe: 'practical',
        },
        {
          name: 'A nice bottle of wine or sparkling with a handwritten note',
          why: 'A bottle for a date night you promise to plan.',
          vibe: 'sentimental',
        },
        {
          name: 'A cheese tasting board or gourmet hamper',
          why: 'Becomes an evening of trying things together.',
          vibe: 'playful',
        },
      ],
      over100: [
        {
          name: 'A good espresso machine or a premium blender',
          why: 'A café-quality habit at home.',
          vibe: 'practical',
        },
        {
          name: 'A tasting-menu dinner for two at a great restaurant',
          why: 'An evening to dress up for and remember.',
          vibe: 'sentimental',
        },
        {
          name: 'A luxury gourmet hamper with wine, cheese and sweets',
          why: 'A whole month of treats in one box.',
          vibe: 'playful',
        },
      ],
    },
  },
];

const CATEGORY_KEYS = GIFT_CATEGORIES.map((c) => c.key);
const BUDGET_KEYS = GIFT_BUDGETS.map((b) => b.key);
const VIBE_KEYS = GIFT_VIBES.map((v) => v.key);
const RECIPIENT_KEYS = GIFT_RECIPIENTS.map((r) => r.key);

export const isGiftCategoryKey = (v: unknown): v is GiftCategoryKey => CATEGORY_KEYS.includes(v as GiftCategoryKey);
export const isGiftBudgetKey = (v: unknown): v is GiftBudgetKey => BUDGET_KEYS.includes(v as GiftBudgetKey);
export const isGiftVibeKey = (v: unknown): v is GiftVibeKey => VIBE_KEYS.includes(v as GiftVibeKey);
export const isRecipientKey = (v: unknown): v is RecipientKey => RECIPIENT_KEYS.includes(v as RecipientKey);

/** Deterministic recommendation for one set of answers. */
export function recommendGifts(answers: GiftFinderAnswers): GiftRecommendation {
  const category = GIFT_CATEGORIES.find((c) => c.key === answers.category) ?? GIFT_CATEGORIES[0];
  const recipient = GIFT_RECIPIENTS.find((r) => r.key === answers.recipient) ?? GIFT_RECIPIENTS[0];
  const budget = GIFT_BUDGETS.find((b) => b.key === answers.budget) ?? GIFT_BUDGETS[0];
  const vibe = GIFT_VIBES.find((v) => v.key === answers.vibe) ?? GIFT_VIBES[0];

  const ideas = category.ideas[budget.key];
  const top = ideas.find((i) => i.vibe === vibe.key) ?? ideas[0];
  const others = ideas.filter((i) => i !== top);

  const backupCategory = GIFT_CATEGORIES.find((c) => c.key === category.backup) ?? GIFT_CATEGORIES[0];
  const backupIdeas = backupCategory.ideas[budget.key];
  const backupIdea = backupIdeas.find((i) => i.vibe === vibe.key) ?? backupIdeas[0];

  return {
    category,
    recipient,
    budget,
    vibe,
    top,
    others,
    backup: { category: backupCategory, idea: backupIdea },
    tip: recipient.tip,
  };
}

/** Query string that lets a result be shared or bookmarked (`?for=partner&style=cozy&budget=under25&vibe=practical`). */
export function buildAnswersQuery(answers: GiftFinderAnswers): string {
  const params = new URLSearchParams({
    for: answers.recipient,
    style: answers.category,
    budget: answers.budget,
    vibe: answers.vibe,
  });
  return params.toString();
}

/** Reads answers back from URL params; returns null when any value is missing or unknown. */
export function parseAnswersFromParams(params: URLSearchParams): GiftFinderAnswers | null {
  const recipient = params.get('for');
  const category = params.get('style');
  const budget = params.get('budget');
  const vibe = params.get('vibe');
  if (!isRecipientKey(recipient) || !isGiftCategoryKey(category) || !isGiftBudgetKey(budget) || !isGiftVibeKey(vibe)) {
    return null;
  }
  return { recipient, category, budget, vibe };
}
