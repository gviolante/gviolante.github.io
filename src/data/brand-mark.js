/** Coordenadas do monograma GV. em pixel-art (grade 13×7 dentro de viewBox 15×9). */
export const BRAND_MARK_VIEWBOX = '0 0 15 9';

export const BRAND_MARK_PIXELS = [
  // G (colunas 1..5, linhas 1..7)
  { x: 2, y: 1, g: 'g' }, { x: 3, y: 1, g: 'g' }, { x: 4, y: 1, g: 'g' },
  { x: 1, y: 2, g: 'g' }, { x: 5, y: 2, g: 'g' },
  { x: 1, y: 3, g: 'g' },
  { x: 1, y: 4, g: 'g' }, { x: 3, y: 4, g: 'g' }, { x: 4, y: 4, g: 'g' }, { x: 5, y: 4, g: 'g' },
  { x: 1, y: 5, g: 'g' }, { x: 5, y: 5, g: 'g' },
  { x: 1, y: 6, g: 'g' }, { x: 5, y: 6, g: 'g' },
  { x: 2, y: 7, g: 'g' }, { x: 3, y: 7, g: 'g' }, { x: 4, y: 7, g: 'g' },
  // V (colunas 7..11, linhas 1..7)
  { x: 7, y: 1, g: 'v' }, { x: 11, y: 1, g: 'v' },
  { x: 7, y: 2, g: 'v' }, { x: 11, y: 2, g: 'v' },
  { x: 7, y: 3, g: 'v' }, { x: 11, y: 3, g: 'v' },
  { x: 7, y: 4, g: 'v' }, { x: 11, y: 4, g: 'v' },
  { x: 8, y: 5, g: 'v' }, { x: 10, y: 5, g: 'v' },
  { x: 8, y: 6, g: 'v' }, { x: 10, y: 6, g: 'v' },
  { x: 9, y: 7, g: 'v' },
  // Ponto caramelo (coluna 13, linha 7)
  { x: 13, y: 7, g: 'dot' },
];
