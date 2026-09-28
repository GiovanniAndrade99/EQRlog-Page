const UNIT_TO_MS: Record<string, number> = {
  s: 1000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

/** Converte strings como "15m", "7d", "24h" em milissegundos. Lanca se o formato for invalido. */
export function parseDurationToMs(value: string): number {
  const match = /^(\d+)\s*(s|m|h|d)$/i.exec(value.trim());
  if (!match) {
    throw new Error(`Formato de duracao invalido: "${value}" (use algo como "15m", "7d", "24h")`);
  }
  const amount = Number(match[1]);
  const unit = match[2]!.toLowerCase();
  return amount * UNIT_TO_MS[unit]!;
}
