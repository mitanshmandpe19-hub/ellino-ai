/**
 * Builds an offscreen 64x64 pixel-art Minecraft skin canvas for Jarvis:
 * friendly character wearing a crisp white & black 'J' hoodie,
 * black trim/cuffs, dark slate jeans, and white-black sneakers.
 */
export function createJarvisSkinCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = false;

  const fill = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  // Clear transparent canvas
  ctx.clearRect(0, 0, 64, 64);

  // ---------------- HEAD (Base 0..31, 0..15) ----------------
  const skin = '#f2c6a0';
  const skinShade = '#dfa87c';
  const hair = '#2b211a';
  const hairHighlight = '#3f3026';

  // Top, Bottom, Right, Front, Left, Back
  fill(8, 0, 8, 8, hair); // Top
  fill(16, 0, 8, 8, skinShade); // Bottom
  fill(0, 8, 8, 8, skin); // Right
  fill(8, 8, 8, 8, skin); // Front
  fill(16, 8, 8, 8, skin); // Left
  fill(24, 8, 8, 8, hair); // Back

  // Hair cap on front, left, right
  fill(8, 8, 8, 2, hair);
  fill(9, 8, 2, 1, hairHighlight);
  fill(8, 10, 1, 1, hair);
  fill(15, 10, 1, 1, hair);
  fill(0, 8, 8, 3, hair);
  fill(16, 8, 8, 3, hair);
  fill(0, 11, 2, 2, hair);
  fill(22, 11, 2, 2, hair);

  // Expressive Eyes & Smile on Head Front (8..15, 8..15)
  fill(9, 11, 2, 1, '#ffffff');
  fill(10, 11, 1, 1, '#141e46');
  fill(13, 11, 2, 1, '#ffffff');
  fill(13, 11, 1, 1, '#141e46');
  // Nose & Smile
  fill(11, 12, 2, 1, skinShade);
  fill(10, 14, 4, 1, '#8d553e');

  // Headphones / Hoodie Ear Trim on Head Outer Overlay (32..63, 0..15)
  fill(32, 8, 8, 8, 'rgba(0,0,0,0)');
  fill(35, 10, 2, 3, '#111827'); // Right headphone cup
  fill(51, 10, 2, 3, '#111827'); // Left headphone cup
  fill(40, 0, 8, 1, '#111827'); // Headband top

  // ---------------- TORSO / WHITE & BLACK 'J' HOODIE (16..39, 16..31) ----------------
  const hoodieWhite = '#f8fafc';
  const hoodieShade = '#e2e8f0';
  const black = '#111827';
  const cyanAccent = '#0284c7';

  // Base torso surfaces
  fill(20, 16, 8, 4, black); // Top shoulders / hood collar
  fill(28, 16, 8, 4, black); // Bottom hem
  fill(16, 20, 4, 12, hoodieShade); // Right side
  fill(20, 20, 8, 12, hoodieWhite); // Front chest
  fill(28, 20, 4, 12, hoodieShade); // Left side
  fill(32, 20, 8, 12, hoodieWhite); // Back

  // Black hood collar & drawstrings + waist rib
  fill(20, 20, 8, 1, black);
  fill(22, 21, 1, 2, '#475569');
  fill(25, 21, 1, 2, '#475569');
  fill(20, 30, 8, 2, black);
  fill(16, 30, 4, 2, black);
  fill(28, 30, 4, 2, black);
  fill(32, 30, 8, 2, black);

  // Bold Black 'J' on Front of White Hoodie (x:22..25, y:23..28)
  fill(22, 23, 4, 1, black); // Top serif of J
  fill(24, 24, 1, 4, black); // Stem of J
  fill(22, 27, 2, 1, black); // Bottom curve of J
  fill(22, 26, 1, 1, cyanAccent); // Small crisp highlight dot

  // Back black stripe & hood Fold on Back (32..39, 20..31)
  fill(33, 20, 6, 3, black);
  fill(35, 24, 2, 5, black);

  // ---------------- RIGHT ARM (40..55, 16..31) & LEFT ARM (32..47, 48..63) ----------------
  const paintArm = (ox: number, oy: number) => {
    fill(ox + 4, oy, 4, 4, hoodieWhite); // Top shoulder
    fill(ox + 8, oy, 4, 4, skin); // Hand bottom
    fill(ox, oy + 4, 4, 9, hoodieWhite); // Sleeve outer
    fill(ox + 4, oy + 4, 4, 9, hoodieWhite); // Sleeve front
    fill(ox + 8, oy + 4, 4, 9, hoodieShade); // Sleeve inner
    fill(ox + 12, oy + 4, 4, 9, hoodieShade); // Sleeve back
    // Black stripe + cuff + hand
    fill(ox + 1, oy + 4, 2, 8, black);
    fill(ox, oy + 12, 16, 1, black); // Black wrist cuff
    fill(ox, oy + 13, 16, 3, skin); // Hands
  };
  paintArm(40, 16); // Right arm
  paintArm(32, 48); // Left arm

  // ---------------- RIGHT LEG (0..15, 16..31) & LEFT LEG (16..31, 48..63) ----------------
  const paintLeg = (ox: number, oy: number) => {
    fill(ox + 4, oy, 4, 4, '#1e293b'); // Waist
    fill(ox + 8, oy, 4, 4, '#0f172a'); // Shoe sole
    fill(ox, oy + 4, 16, 9, '#1e293b'); // Dark jeans
    fill(ox + 5, oy + 4, 1, 9, '#334155');
    // White & black sneakers
    fill(ox, oy + 13, 16, 2, black);
    fill(ox, oy + 15, 16, 1, '#f8fafc');
    fill(ox + 4, oy + 13, 4, 1, '#f8fafc'); // Laces accent
  };
  paintLeg(0, 16); // Right leg
  paintLeg(16, 48); // Left leg

  return canvas;
}

export function setJarvisMouthState(
  canvas: HTMLCanvasElement | null,
  open: boolean
): void {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  // Clear mouth band (x: 10..13, y: 13..15) back to skin tone
  ctx.fillStyle = '#f2c6a0';
  ctx.fillRect(10, 13, 4, 3);
  if (open) {
    // Open speaking mouth with crisp lip & interior contrast
    ctx.fillStyle = '#5c2c20';
    ctx.fillRect(10, 13, 4, 2);
    ctx.fillStyle = '#f8d8c0';
    ctx.fillRect(11, 13, 2, 1);
  } else {
    // Relaxed friendly smile
    ctx.fillStyle = '#8d553e';
    ctx.fillRect(10, 14, 4, 1);
  }
}

export function createJarvisSkinDataUrl(): string {
  const canvas = createJarvisSkinCanvas();
  return canvas ? canvas.toDataURL('image/png') : '';
}
