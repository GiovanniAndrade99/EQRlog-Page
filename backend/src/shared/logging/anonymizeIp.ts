import { isIP } from "node:net";

/**
 * Anonimiza um endereco IP antes de ir para o log (LGPD: minimizacao).
 * Mantem so o prefixo de rede, o bastante para ver de onde vem um ataque
 * (mesma faixa repetindo rate limit, por exemplo) sem identificar a pessoa:
 *   - IPv4: zera o ultimo octeto        203.0.113.57      -> 203.0.113.0
 *   - IPv6: mantem os 3 primeiros grupos 2001:db8:85a3::1  -> 2001:db8:85a3::
 *   - IPv4 mapeado em IPv6 (::ffff:1.2.3.4) e tratado como IPv4.
 * Qualquer valor que nao seja um IP valido vira "invalid" (nunca e logado cru).
 */
export function anonymizeIp(ip: unknown): string | undefined {
  if (ip === undefined || ip === null || ip === "") return undefined;
  if (typeof ip !== "string") return "invalid";

  const mapped = ip.toLowerCase().startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(mapped) === 4) {
    const parts = mapped.split(".");
    return `${parts[0]}.${parts[1]}.${parts[2]}.0`;
  }

  if (isIP(ip) === 6) {
    const [head = "", tail = ""] = ip.toLowerCase().split("::");
    const headGroups = head ? head.split(":") : [];
    const tailGroups = tail ? tail.split(":") : [];
    const missing = 8 - headGroups.length - tailGroups.length;
    const groups = ip.includes("::")
      ? [...headGroups, ...Array<string>(Math.max(missing, 0)).fill("0"), ...tailGroups]
      : headGroups;
    return `${groups.slice(0, 3).map((g) => g.replace(/^0+(?=.)/, "")).join(":")}::`;
  }

  return "invalid";
}
