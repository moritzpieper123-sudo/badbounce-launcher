/* Overview page data: one entry per standard Konzept (Opt rounds #3 to #13, standards 2026-11-23).
   `id` matches the files in the vault: Konzepte/Konzept <k>/Final/<id> video.mp4 | thumbnail.png | description.txt.
   The finals are reference only and are never uploaded. `alt` = older ids, so old final files still match. */
export interface Concept { id: string; k: number; name: string; about: string; facts: string[]; alt?: string[] }
export const CONCEPTS: Concept[] = [
  { id: 'K1', k: 1, name: 'V1 Crusher', about: 'One ball in a ring with a newly generated press. Every hit crushes the balls into more balls, the counter heats up from white to red, and the ring bursts at the very last spawn.', facts: ['1 ball → 5,000', '60 s+', 'New machine every video'] },
  { id: 'K4', k: 4, name: 'V2 Escape', about: 'A ball is trapped inside thousands of thin rotating rings. Its own free flight opens a corridor, the passed rings dissolve, and the counter drops to zero as it escapes.', facts: ['≈2,900 rings', '60 s+', 'Song gate'] },
  { id: 'K5a', k: 5, name: 'V3 Flag Wars', about: '4 colour balls start in the centre. Every wall bounce adds lines, any other ball that touches a line cuts it. A ball with no lines is out, the last one wins.', facts: ['4 balls', '60 s+', 'Strict cut rule'], alt: ['K5'] },
  { id: 'K5c', k: 5, name: 'V4 Column Break', about: 'One ball sinks through a tall column of lines. The camera follows it, the bands stretch like a trampoline, and every bounce breaks twice as many lines as the one before.', facts: ['65,535 lines', '≈62 s', 'x2 every bounce'], alt: ['K5C'] },
  { id: 'K6a', k: 6, name: 'V5 Math Duel', about: 'Two balls break two towers of glass blocks with maths damage, Factorial vs Fibonacci. The first one to touch the checkered finish line wins.', facts: ['11 blocks', '≈67 s', 'Factorial vs Fibonacci'], alt: ['K6'] },
  { id: 'K10', k: 10, name: 'V6 Jackpot', about: 'A crusher spins like a slot machine and slams the balls into one of 8 boxes: multiply, shrink, grow or die. One ball escalates until the arena bursts.', facts: ['1 ball → 8,000+', '≈58 s', 'Wall ticks'] },
];
