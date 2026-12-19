export const FLOWERS_DATA = [
  {
    id: 'rose',
    name: 'Rose',
    description: 'Velvety crimson petals spiraling around a timeless, fragrant heart.',
    color: '#e11d48',
  },
  {
    id: 'tulip',
    name: 'Tulip',
    description: 'Graceful cup-shaped blooms glowing with warm spring coral.',
    color: '#fb7185',
  },
  {
    id: 'sunflower',
    name: 'Sunflower',
    description: 'Radiant golden rays turning joyfully toward the sun.',
    color: '#facc15',
  },
  {
    id: 'lotus',
    name: 'Lotus',
    description: 'Serene layered blush petals opening in quiet harmony.',
    color: '#f472b6',
  },
  {
    id: 'lavender',
    name: 'Lavender',
    description: 'Slender violet spikes carrying a soothing, dreamy aroma.',
    color: '#8b5cf6',
  },
  {
    id: 'marigold',
    name: 'Marigold',
    description: 'Ruffled saffron-orange blossoms bursting with vibrant warmth.',
    color: '#f97316',
  },
  {
    id: 'daisy',
    name: 'Daisy',
    description: 'Crisp white petals circling a bright, cheerful golden center.',
    color: '#f8fafc',
  },
  {
    id: 'orchid',
    name: 'Orchid',
    description: 'Exotic magenta symmetry with a delicate, sculpted lip.',
    color: '#d946ef',
  },
  {
    id: 'cherry_blossom',
    name: 'Cherry Blossom',
    description: 'Soft sakura-pink petals celebrating fleeting, gentle beauty.',
    color: '#fbcfe8',
  },
  {
    id: 'poppy',
    name: 'Poppy',
    description: 'Papery scarlet petals dancing lightly in the meadow breeze.',
    color: '#ef4444',
  },
  {
    id: 'bluebell',
    name: 'Bluebell',
    description: 'Nodding indigo bells chiming softly along woodland slopes.',
    color: '#6366f1',
  },
  {
    id: 'hibiscus',
    name: 'Hibiscus',
    description: 'Bold tropical petals crowned with a sun-kissed stamen.',
    color: '#f43f5e',
  },
];

export const FLOWERS_BY_ID = Object.fromEntries(
  FLOWERS_DATA.map((flower) => [flower.id, flower])
);
