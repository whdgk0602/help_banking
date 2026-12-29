/** 100000 → "10만 원" */
export function formatWon(amount: number): string {
  const eok = Math.floor(amount / 100_000_000);
  const man = Math.floor((amount % 100_000_000) / 10_000);
  const rest = amount % 10_000;
  const units = [eok && `${eok.toLocaleString("ko-KR")}억`, man && `${man.toLocaleString("ko-KR")}만`];
  const big = units.filter(Boolean).join(" ");
  if (!rest) return `${big} 원`.trim();
  return `${big} ${rest.toLocaleString("ko-KR")}원`.trim();
}
