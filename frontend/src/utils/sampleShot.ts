/** Draws a fictional screenshot, so the checker can be tried without a real one. */
export function sampleShot(title: string, text: string): Promise<File> {
  const canvas = document.createElement('canvas');
  const width = 900;
  const pen = canvas.getContext('2d')!;
  const font = '30px system-ui, "Noto Sans Devanagari", sans-serif';
  pen.font = font;

  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (pen.measureText(next).width > width - 140 && line) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
  }

  canvas.width = width;
  canvas.height = 220 + lines.length * 52;
  pen.fillStyle = '#eef1f5';
  pen.fillRect(0, 0, width, canvas.height);
  pen.fillStyle = '#ffffff';
  pen.fillRect(30, 130, width - 60, lines.length * 52 + 50);
  pen.fillStyle = '#111827';
  pen.font = `bold ${font}`;
  pen.fillText(title, 40, 60);
  pen.font = font;
  pen.fillStyle = '#6b7280';
  pen.fillText('SAMPLE - fictional', 40, 105);
  pen.fillStyle = '#111827';
  lines.forEach((line, i) => pen.fillText(line, 60, 185 + i * 52));

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(new File([blob], 'sample.png', { type: 'image/png' })) : reject(new Error('canvas'))), 'image/png'),
  );
}
