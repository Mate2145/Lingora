type RankedWord = {
  vocabId: string;
  lemma: string;
  frequencyRank: number | null;
};

export function chunkWords<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function sortRankedWords(words: RankedWord[]) {
  return [...words].sort((a, b) => {
    const rankA = a.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    const rankB = b.frequencyRank ?? Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return a.lemma.localeCompare(b.lemma);
  });
}
